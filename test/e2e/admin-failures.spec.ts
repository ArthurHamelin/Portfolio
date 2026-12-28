import { expect, test } from './test'
import type { Page } from './test'
import * as boards from '../../server/database/boardData'
import { applicationContacts, applications, contacts, letterBlocks, letters, mails } from '../../server/database/schema'
import type { Database } from '../../server/database/client'
import { enter, plugAuthenticator, prepareAdminDatabase } from './adminArea'

// What the screens of the private area say when the server does not answer, or refuses (Spec 21, mockup V2 board
// AdminErreur): the sentence, and the way out.

const SHEET = `/admin/candidatures/${boards.applicationId(1)}`
let database: Database | null

test.beforeEach(async ({ page }) => {
  database = await prepareAdminDatabase()
  test.skip(!database, 'no PostgreSQL on this machine: docker compose up -d')
  await database!.insert(contacts).values(boards.boardContacts)
  await database!.insert(applications).values(boards.boardApplications)
  await database!.insert(applicationContacts).values(boards.boardApplicationContacts)
  await database!.insert(letters).values(boards.boardLetters)
  await database!.delete(letterBlocks)
  await database!.insert(letterBlocks).values(boards.boardLetterBlocks)
  await plugAuthenticator(page)
})

test.afterEach(async () => {
  await database?.$client.end()
})

/**
 * Makes the requests of an address fail until told otherwise.
 * @param page The page.
 * @param path The address, after `/api/admin/`.
 * @param method Their method.
 * @returns What lets them pass again.
 */
async function breakRequests(page: Page, path: string, method = 'GET'): Promise<() => Promise<void>> {
  const address = new RegExp(`/api/admin/${path}(?:\\?.*)?$`)
  await page.route(address, route => route.request().method() === method ? route.fulfill({ status: 503, json: {} }) : route.fallback())
  return () => page.unroute(address)
}

const SCREENS = [
  { path: '/admin', request: 'dashboard', title: 'Bonjour Arthur' },
  { path: '/admin/candidatures', request: 'applications', title: 'Candidatures' },
  { path: SHEET, request: 'applications/[^/]+', title: 'Chef de projet IT' },
  { path: `${SHEET}/ecrire`, request: 'applications/[^/]+/mail', title: 'Écrire à Camille Martin' },
  { path: '/admin/contacts', request: 'contacts', title: 'Contacts' },
  { path: `/admin/contacts/${boards.contactId(1)}`, request: 'contacts/[^/]+', title: 'Camille Martin' },
  { path: '/admin/lettres', request: '(?:letters|letter-blocks)', title: 'Lettres' },
]

test('a screen that could not load says so, and loads when asked again', async ({ page }) => {
  await enter(page, '/admin')
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Arthur' })).toBeVisible()
  for (const { path, request, title } of SCREENS) {
    const repair = await breakRequests(page, request)
    await page.goto(path)
    const failure = page.getByRole('alert')
    await expect(failure).toContainText('Impossible de charger')
    await repair()
    await failure.getByRole('button', { name: 'Réessayer' }).click()
    await expect(failure).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  }
})

test('an address that leads nowhere says so', async ({ page }) => {
  const nowhere = '00000000-0000-4000-8000-00000000dead'
  await enter(page, '/admin')
  // The sign-in must be over before another address is opened.
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Arthur' })).toBeVisible()
  for (const path of ['candidatures', 'contacts', 'lettres']) {
    await page.goto(`/admin/${path}/${nowhere}`)
    await expect(page.getByText('Rien à cette adresse')).toBeVisible()
  }
})

test('a change that was not saved is said where it was made, and nothing typed is lost', async ({ page }) => {
  await enter(page, SHEET)
  const dialog = page.getByRole('dialog')
  const others = page.getByRole('button', { name: 'Autres actions' })

  const repairStatus = await breakRequests(page, 'applications/[^/]+/status', 'POST')
  await page.getByRole('button', { name: 'Marquer : Proposition' }).click()
  await expect(page.getByText('Statut non changé. Réessaie.')).toBeVisible()
  await repairStatus()

  await others.click()
  await page.getByRole('menuitem', { name: 'Modifier la candidature' }).click()
  await dialog.getByLabel('Lieu').fill('Rennes')
  await dialog.getByLabel('Envoyée par').selectOption('LinkedIn')
  await dialog.getByLabel('CV envoyé').selectOption('Aucun, ou un autre')
  await dialog.getByLabel('Le', { exact: true }).last().fill('2026-12-01')
  const repairSheet = await breakRequests(page, 'applications/[^/]+', 'PATCH')
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Pas enregistré. Ce que tu as tapé est toujours là.')
  await repairSheet()
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('LinkedIn, le 01/12/2026')).toBeVisible()

  await others.click()
  await page.getByRole('menuitem', { name: 'Choisir le contact' }).click()
  await breakRequests(page, 'applications/[^/]+/people', 'POST')
  await dialog.getByLabel('Chercher dans tes contacts').fill('Robin')
  await dialog.getByRole('button', { name: 'Ajouter Robin Chevalier' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Pas enregistré. Réessaie.')
  await breakRequests(page, 'contacts')
  await dialog.getByLabel('Chercher dans tes contacts').fill('Swann')
  await expect(dialog.getByRole('alert')).toHaveText('Tes contacts n’ont pas pu être lus. Réessaie.')
})

test('an e-mail that is refused or not sent says why, and stays a draft', async ({ page }) => {
  await enter(page, `${SHEET}/ecrire`)
  const message = page.getByRole('textbox', { name: 'Ton message' })
  const alert = page.getByRole('alert')
  const dialog = page.getByRole('dialog')
  const drawn = page.frameLocator('iframe')
  // The text typed is drawn: the draft can be sent.
  await message.fill('Un premier texte.')
  await expect(drawn.getByText('Un premier texte.')).toBeVisible()

  const repairSave = await breakRequests(page, 'applications/[^/]+/mail', 'PUT')
  await message.fill('Un texte de plus.')
  await expect(page.getByText('Pas enregistré. Ce que tu as tapé est toujours là.')).toBeVisible()
  await page.getByRole('button', { name: 'Envoyer un test' }).click()
  await page.getByRole('button', { name: 'Envoyer…' }).click()
  await expect(dialog).toHaveCount(0)
  await repairSave()
  await page.getByRole('button', { name: 'Réessayer' }).click()
  await expect(drawn.getByText('Un texte de plus.')).toBeVisible()

  await breakRequests(page, 'mails/[^/]+/test', 'POST')
  await page.getByRole('button', { name: 'Envoyer un test' }).click()
  await expect(alert).toContainText('L’envoi a échoué chez le prestataire d’e-mail.')

  const answers = [
    { status: 503, json: {}, says: 'Le site n’a pas répondu.' },
    { status: 409, json: { data: { reason: 'cap' } }, says: 'le plafond de 20 e-mails par jour est atteint' },
    { status: 200, json: { state: 'failed' }, says: 'L’envoi a échoué chez le prestataire d’e-mail.' },
  ]
  for (const { says, ...answer } of answers) {
    await page.route(/\/api\/admin\/mails\/[^/]+\/send$/, route => route.fulfill(answer), { times: 1 })
    if (!await dialog.isVisible()) await page.getByRole('button', { name: 'Envoyer…' }).click()
    await dialog.getByRole('button', { name: 'Confirmer avec ma clé d’accès' }).click()
    await expect(alert.filter({ hasText: says })).toBeVisible()
  }
  expect((await database!.select().from(mails)).map(({ state }) => state)).toEqual(['draft'])
})

test('an e-mail whose sending was not confirmed waits for what he knows of it', async ({ page }) => {
  const lost = { applicationId: boards.applicationId(1), contactId: boards.contactId(1), template: 'follow-up', language: 'fr', subject: 'Ma candidature', message: 'Bonjour', state: 'sending' } as const
  await database!.insert(mails).values({ ...lost, attemptedAt: new Date() })
  await enter(page, `${SHEET}/ecrire`)
  await expect(page.getByText('L’envoi est en cours.')).toBeVisible()
  await database!.update(mails).set({ attemptedAt: new Date(Date.now() - 10 * 60_000) })
  await page.getByRole('button', { name: 'Vérifier' }).click()

  const repair = await breakRequests(page, 'mails/[^/]+/settle', 'POST')
  await page.getByRole('button', { name: 'Il n’est pas parti' }).click()
  await expect(page.getByRole('alert')).toHaveText('Pas enregistré. Réessaie.')
  await repair()
  await page.getByRole('button', { name: 'Il n’est pas parti' }).click()
  await expect(page.getByRole('textbox', { name: 'Ton message' })).toHaveValue('Bonjour')

  await database!.update(mails).set({ state: 'sending', attemptedAt: new Date(Date.now() - 10 * 60_000) })
  await page.reload()
  await page.getByRole('button', { name: 'Il est parti' }).click()
  await expect(page).toHaveURL(SHEET)
  expect((await database!.select().from(mails)).map(({ state }) => state)).toEqual(['sent'])
})
