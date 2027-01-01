import { useRuntimeConfig } from 'nuxt/server'
import type { RequestEvent } from 'nuxt/server'
import siteContent from '#mail-content'
import { insertAuditEntry, isKnownBrowser, isKeyReported } from '../repositories/audit'
import { browserLabel } from './clientAddress'
import { hasKnownBrowserCookie } from './databaseBudget'
import { keyFingerprint, readModelKeyState } from './modelKey'
import { isMailReady, sendMail } from './sendMail'

/** How long a request waits for its alert, in milliseconds. */
const PATIENCE = 5_000

/** What happened, by alert: its subject and its first sentence. */
const ALERTS = {
  'passkey-added': { subject: 'Une clé d’accès a été ajoutée', text: 'Une clé d’accès vient d’être ajoutée à ton espace privé' },
  'password-saved': { subject: 'Un mot de passe a été enregistré', text: 'Un mot de passe et son code viennent d’être enregistrés pour ton espace privé' },
  'new-browser': { subject: 'Connexion depuis un nouveau navigateur', text: 'Une connexion à ton espace privé vient d’un navigateur que le site ne reconnaît pas' },
  'cloned-passkey': { subject: 'Une clé d’accès a peut-être été copiée', text: 'Une connexion a été refusée : le compteur de cette clé d’accès est revenu en arrière, une copie en circule peut-être' },
}

/**
 * Writes to Arthur, in plain text. An alert that cannot leave never stops what it tells about: the audit log keeps it.
 * @param subject Its subject.
 * @param text Its text.
 */
async function writeToArthur(subject: string, text: string): Promise<void> {
  if (!isMailReady()) return
  const { profile, contact } = siteContent
  const sending = sendMail({
    from: { name: profile.name, address: useRuntimeConfig().mail.from },
    to: { name: profile.name, address: contact.email },
    replyTo: contact.email,
    subject,
    text,
    headers: { 'Auto-Submitted': 'auto-generated' },
    attachments: [],
  }).catch((error: Error) => console.warn(`[admin] an alert did not leave: ${error.message}`))
  let timer: NodeJS.Timeout | undefined
  await Promise.race([sending, new Promise((resolve) => {
    timer = setTimeout(resolve, PATIENCE)
  })])
  clearTimeout(timer)
}

/**
 * Writes to Arthur that something happened to the access of his area (Spec 21, “Audit and alerts”).
 * @param event The request behind it.
 * @param alert What happened.
 * @param passkeyLabel The label of the passkey; none for the password and its code.
 */
export async function sendAlert(event: RequestEvent, alert: keyof typeof ALERTS, passkeyLabel?: string): Promise<void> {
  const { subject, text } = ALERTS[alert]
  const way = passkeyLabel === undefined ? 'Moyen de connexion : mot de passe et code' : `Clé d’accès : ${passkeyLabel}`
  const when = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })
  await writeToArthur(subject, `${text}.\n\n${way}\nNavigateur : ${browserLabel(event)}\nDate : ${when}\n\nSi ce n’est pas toi, ouvre l’écran Sécurité, ferme les sessions et retire la clé ou le mot de passe : ${useRuntimeConfig().adminOrigin}/admin/securite\n`)
}

/**
 * Writes to Arthur when a sign-in comes from a browser without the cookie of a former sign-in, or under a name the audit
 * log does not know: the name alone is that of any Safari on a Mac. To call before the sign-in is logged.
 * @param event The request.
 * @param passkeyLabel The label of the passkey; none for the password and its code.
 */
export async function alertNewBrowser(event: RequestEvent, passkeyLabel?: string): Promise<void> {
  try {
    if (!hasKnownBrowserCookie(event) || !await isKnownBrowser(browserLabel(event))) await sendAlert(event, 'new-browser', passkeyLabel)
  }
  catch {
    // The session is open by now: an error here would refuse a sign-in that took place.
    console.warn('[admin] the browser of a sign-in could not be checked')
  }
}

/**
 * Writes to Arthur when the provider refuses the key of the language model, once per key: a key is replaced, not mended.
 * Called every night, since he may not open the area for days. It never throws.
 */
export async function alertRefusedModelKey(): Promise<void> {
  try {
    if (await readModelKeyState() !== 'refused') return
    const target = `empreinte ${await keyFingerprint()}`
    if (await isKeyReported(target)) return
    await insertAuditEntry({ action: 'model-key.checked', target, result: 'refused' })
    await writeToArthur('La clé de l’IA est refusée', `Anthropic refuse la clé qui sert aux lettres et aux CV de ton espace privé. Elle a peut-être été révoquée ou désactivée.\n\nL’IA est coupée en attendant ; le reste marche normalement. Pour la remettre : crée une nouvelle clé de production dans la Console Claude, puis remets le site en ligne avec elle.\n\n${useRuntimeConfig().adminOrigin}/admin\n`)
  }
  catch {
    console.warn('[admin] the key of the model could not be reported')
  }
}
