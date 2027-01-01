import { eq } from 'drizzle-orm'
import { expect, test } from './test'
import * as boards from '../../server/database/boardData'
import { applicationContacts, applications, contacts, letterBlocks, letters, mails } from '../../server/database/schema'
import type { Database } from '../../server/database/client'
import { enter, plugAuthenticator, prepareAdminDatabase } from './adminArea'

// The less common paths of the private area (Specs 22, 26 and 28): lists still empty or a search without result, an e-mail
// of another kind or to another person, a letter without a person, an application marked or noted afterwards.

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

const LETTER = `/admin/lettres/${boards.boardLetters[0]!.id}`

test('each list says what it is for on the first day', async ({ page }) => {
  await database!.delete(applications)
  await database!.delete(contacts)
  await enter(page, '/admin/contacts')
  await page.getByRole('button', { name: 'Ajouter un contact' }).click()
  await expect(page.getByRole('dialog', { name: 'Nouveau contact' })).toBeVisible()
  await page.goto('/admin/lettres')
  await expect(page.getByRole('heading', { name: 'Aucune lettre pour l’instant' })).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveCount(0)
  await page.goto('/admin/candidatures')
  await expect(page.getByRole('heading', { name: 'Aucune candidature pour l’instant' })).toBeVisible()
})

test('a search without result is said, and taken back', async ({ page }) => {
  await enter(page, '/admin/contacts')
  // The sign-in must be over before another address is opened.
  await expect(page.getByRole('searchbox')).toBeVisible()
  for (const path of ['/admin/contacts', '/admin/lettres', '/admin/candidatures?statut=sent', '/admin/candidatures']) {
    await page.goto(path)
    await page.getByRole('searchbox').fill('zzz')
    await expect(page.getByText('Rien pour « zzz »')).toBeVisible()
    await page.getByRole('button', { name: 'Tout afficher' }).click()
    await expect(page.getByText('Rien pour « zzz »')).toHaveCount(0)
    await expect(page.getByRole('searchbox')).toHaveValue('')
  }
})

test('an e-mail follows its kind, its language and its person', async ({ page }) => {
  const swann = boards.boardContacts.find(({ lastName }) => lastName === 'Muller')!
  // Two people at Entreprise K, and no letter yet: the first contact is written from scratch.
  await enter(page, `/admin/candidatures/${boards.applicationId(11)}/ecrire`)
  const main = page.getByRole('main')
  const subject = page.getByLabel('Objet')
  const people = page.getByRole('combobox', { name: 'À', exact: true })
  await people.selectOption({ label: 'Swann Muller <swann.muller@entreprise-k.example>' })
  await expect(page.getByRole('heading', { level: 1, name: 'Écrire à Swann Muller' })).toBeVisible()

  await main.getByRole('button', { name: 'Candidature', exact: true }).click()
  await expect(page.getByLabel('CV joint')).toHaveValue('site-one-page-fr')
  const french = await subject.inputValue()
  await main.getByRole('button', { name: 'English' }).click()
  await expect(page.getByLabel('CV joint')).toHaveValue('site-one-page-en')
  await expect(subject).not.toHaveValue(french)
  // A subject of his own stays, whatever he changes next.
  await subject.fill('My own words')
  await main.getByRole('button', { name: 'Merci', exact: true }).click()
  await expect(subject).toHaveValue('My own words')
  await expect(page.getByLabel('CV joint')).toHaveCount(0)
  await page.getByLabel('Jour de l’échange').fill('2026-12-22')
  await page.getByRole('textbox', { name: 'Ton message' }).fill('Thank you for your time.')
  const drawn = page.frameLocator('iframe')
  await expect(drawn.getByText('Thank you for your time.')).toBeVisible()
  for (const view of ['Téléphone', 'Sombre']) {
    await page.getByRole('button', { name: view, exact: true }).click()
    await expect(drawn.getByText('Thank you for your time.')).toBeVisible()
  }
  await expect.poll(async () => (await database!.select().from(mails)).find(({ contactId }) => contactId === swann.id)).toMatchObject({ template: 'thank-you', language: 'en', metOn: '2026-12-22', cvFile: null })
})

test('what he typed stays with its person when he chooses another at once', async ({ page }) => {
  const swann = boards.boardContacts.find(({ lastName }) => lastName === 'Muller')!
  await enter(page, `/admin/candidatures/${boards.applicationId(11)}/ecrire`)
  const message = page.getByRole('textbox', { name: 'Ton message' })
  // The first save is over once the e-mail is drawn.
  await expect(page.frameLocator('iframe').locator('body')).not.toBeEmpty()
  // The answer of the server waits, as when its database wakes up.
  await page.route('**/api/admin/applications/*/mail', async (route) => {
    if (route.request().method() === 'GET') await new Promise(resolve => setTimeout(resolve, 1000))
    await route.continue()
  })
  await message.fill('Only for the first person.')
  await page.getByRole('combobox', { name: 'À', exact: true }).selectOption({ label: 'Swann Muller <swann.muller@entreprise-k.example>' })
  await expect(message).toHaveCount(0)
  await expect(message).toHaveValue('')
  await expect.poll(async () => (await database!.select().from(mails)).filter(mail => mail.message === 'Only for the first person.').map(mail => mail.contactId === swann.id)).toEqual([false])
})

test('the letter is not copied into an e-mail before it is finished, nor beyond the limit', async ({ page }) => {
  await enter(page, `/admin/candidatures/${boards.applicationId(1)}/ecrire`)
  const application = page.getByRole('main').getByRole('button', { name: 'Candidature', exact: true })
  await application.click()
  const copy = page.getByRole('button', { name: 'Reprendre le texte de la lettre' })
  await expect(copy).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByText('La motivation de la lettre est à écrire.')).toBeVisible()

  await database!.update(letters).set({ paragraphs: ['Accroche.', 'Parcours.', 'Motivation.', 'Conclusion.'] }).where(eq(letters.applicationId, boards.applicationId(1)))
  await page.reload()
  await application.click()
  const message = page.getByRole('textbox', { name: 'Ton message' })
  await message.fill('a'.repeat(4990))
  await expect(page.getByText('Avec ton message, le texte de la lettre dépasse la limite.')).toBeVisible()
  await copy.click({ force: true })
  await expect(message).toHaveValue(/^a+$/)
})

test('a letter to a company names nobody, and shows every fact', async ({ page }) => {
  await database!.delete(applicationContacts).where(eq(applicationContacts.applicationId, boards.applicationId(1)))
  await database!.update(letters).set({ paragraphs: ['', '', '', ''] }).where(eq(letters.applicationId, boards.applicationId(1)))
  await enter(page, LETTER)
  await expect(page.getByText('Aucun contact sur la candidature : la lettre s’adresse à l’entreprise.')).toBeVisible()
  const facts = page.getByRole('button', { name: /^Insérer : / })
  const few = await facts.count()
  await page.getByRole('button', { name: /^Voir \d+ autres? faits?/ }).click()
  expect(await facts.count()).toBeGreaterThan(few)
  // Without a cursor anywhere, a fact goes to the motivation.
  await facts.last().click()
  await expect(page.getByLabel('Motivation')).not.toHaveValue('')
  await page.getByRole('button', { name: 'Voir moins de faits' }).click()
  await expect(facts).toHaveCount(few)
  await page.getByLabel('Objet').fill('')
  await expect(page.getByText('L’objet est vide.')).toBeVisible()
  await page.getByLabel('Objet').fill('Candidature [poste]')
  await expect(page.getByText('[poste] est encore à remplir.')).toBeVisible()
  await page.getByRole('button', { name: 'Proposer un premier jet' }).click()
  await expect(page.getByRole('dialog').getByText('Le nom et l’adresse d’un contact')).toBeVisible()
})

test('a letter that is not ready is not printed from its address', async ({ page }) => {
  await enter(page, `${LETTER}/imprimer`)
  await expect(page.getByText('Cette lettre n’est pas prête à partir : l’éditeur dit ce qui manque.')).toBeVisible()
  await database!.update(letters).set({ paragraphs: ['Accroche.', 'Parcours.', 'Motivation.', 'Conclusion.'] }).where(eq(letters.applicationId, boards.applicationId(1)))
  await page.reload()
  await expect(page.getByText('Cette lettre est encore un brouillon : imprime-la depuis l’éditeur.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimer' })).toHaveCount(0)
})

test('a new base paragraph starts from its tab', async ({ page }) => {
  await enter(page, '/admin/lettres?vue=paragraphes')
  await page.getByRole('button', { name: 'Nouveau paragraphe' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nouveau paragraphe' })
  await dialog.getByLabel('Nom').fill('Associations')
  await dialog.getByLabel('Texte').fill('Un paragraphe de plus.')
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: 'Associations' })).toBeVisible()
  await page.getByRole('button', { name: /^Lettres/ }).click()
  await expect(page).toHaveURL('/admin/lettres')
})

test('what happened is noted afterwards: a call, the last follow-up, then how it ended', async ({ page }) => {
  const id = boards.applicationId(2)
  // Sent long ago by the career site: a follow-up is due, and he sends it himself.
  await database!.update(applications).set({ sentAt: new Date('2026-11-02T10:00:00+01:00') }).where(eq(applications.id, id))
  await enter(page, `/admin/candidatures/${id}`)
  const dialog = page.getByRole('dialog')
  const steps = page.locator('section', { has: page.getByRole('heading', { name: 'Historique' }) }).getByRole('listitem')
  for (const day of ['2026-11-10', '2026-11-20']) {
    await page.getByRole('button', { name: 'J’ai relancé' }).click()
    await dialog.getByLabel('Envoyée le').fill(day)
    await dialog.getByRole('button', { name: 'Noter la relance' }).click()
    await expect(dialog).toHaveCount(0)
  }
  await expect(steps.filter({ hasText: 'Relance envoyée' })).toHaveCount(2)

  await page.getByRole('button', { name: 'Autres actions' }).click()
  await page.getByRole('menuitem', { name: 'Ajouter un entretien' }).click()
  await dialog.getByLabel('Le', { exact: true }).fill('2026-12-01')
  await dialog.getByLabel('À', { exact: true }).fill('10:00')
  await dialog.getByLabel('Forme').selectOption('Téléphone')
  await dialog.getByLabel('Passer la candidature à « Entretien »').uncheck()
  await dialog.getByRole('button', { name: 'Ajouter' }).click()
  await expect(steps.filter({ hasText: 'par téléphone' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Statut actuel : Envoyée' })).toBeVisible()

  await page.getByRole('button', { name: 'Marquer : Terminée' }).click()
  await dialog.getByLabel('Issue').selectOption('Refusée')
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('button', { name: 'Statut actuel : Terminée' })).toBeVisible()
  expect((await database!.select().from(applications).where(eq(applications.id, id)))[0]).toMatchObject({ status: 'closed', outcome: 'refused' })
})
