import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { eq } from 'drizzle-orm'
import * as boards from '../../server/database/boardData'
import { applicationContacts, applications, contacts, letters, mails, sessions } from '../../server/database/schema'
import type { Database } from '../../server/database/client'
import { enter, plugAuthenticator, prepareAdminDatabase } from './adminArea'

// The contacts on their screens (Specs 21 and 22), with a real session. What the routes refuse is in
// test/server/contacts.test.ts.

let database: Database | null
const ID = boards.contactId(1)

test.beforeEach(async ({ page }) => {
  database = await prepareAdminDatabase()
  test.skip(!database, 'no PostgreSQL on this machine: docker compose up -d')
  await plugAuthenticator(page)
  await database!.insert(contacts).values(boards.boardContacts)
  await database!.insert(applications).values(boards.boardApplications)
  await database!.insert(applicationContacts).values(boards.boardApplicationContacts)
  await database!.insert(mails).values(boards.boardMails)
  await database!.insert(letters).values(boards.boardLetters)
})

test.afterEach(async () => {
  await database?.$client.end()
})

test('a contact is added in a dialog, found, and corrected', async ({ page }) => {
  await enter(page, '/admin/contacts')
  await expect(page.getByText('17 contacts affichés sur 17')).toBeVisible()
  // Those who wait come first, in their group; the closed applications close the list.
  await expect(page.getByRole('main').getByText(/attendent un signe de toi\.$/)).toBeVisible()
  await expect(page.getByRole('rowheader')).toHaveText([/^Attendent un signe de toi/, /^En cours/, /^Candidature terminée/])
  await page.keyboard.press('n')
  const dialog = page.getByRole('dialog', { name: 'Nouveau contact' })
  await expect(dialog.getByRole('textbox', { name: 'Prénom et nom' })).toBeFocused()
  await page.keyboard.type('Élise Le Goff')
  await dialog.getByRole('textbox', { name: 'Adresse professionnelle' }).fill('CAMILLE.martin@entreprise-a.example')
  await dialog.getByRole('textbox', { name: 'Entreprise' }).fill('Entreprise Z')
  await dialog.getByRole('button', { name: 'Ajouter le contact' }).click()
  // Without a source nothing leaves: the browser says it on the field.
  await expect(dialog.getByRole('textbox', { name: /^Où as-tu trouvé/ })).toBeFocused()
  await page.keyboard.type('Son site')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('alert')).toHaveText('Cette adresse est déjà dans tes contacts.')
  await dialog.getByRole('textbox', { name: 'Adresse professionnelle' }).fill('elise.legoff@entreprise-z.example')
  await dialog.getByText('Ajouter des détails').click()
  await dialog.getByRole('button', { name: 'Anglais' }).click()
  await dialog.getByRole('button', { name: 'Ajouter le contact' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'Élise Le Goff est dans tes contacts.' })).toBeVisible()
  await expect(page.getByText('18 contacts affichés sur 18')).toBeVisible()

  await page.getByRole('searchbox').fill('le goff')
  await expect(page.getByRole('link', { name: /^Ouvrir la fiche/ })).toHaveCount(1)
  await page.getByRole('link', { name: 'Ouvrir la fiche de Élise Le Goff' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Élise Le Goff')
  // Nobody is written to without an application: the card says where to go.
  await expect(page.getByRole('region', { name: 'À faire avec cette personne' }).getByRole('heading')).toHaveText('Pas encore de candidature')
  await expect(page.getByRole('definition').filter({ hasText: 'Anglais' })).toBeVisible()
  await page.getByRole('button', { name: 'Autres actions' }).click()
  await page.getByRole('menuitem', { name: 'Modifier la personne' }).click()
  const editing = page.getByRole('dialog')
  await editing.getByLabel('Rôle').fill('Directrice')
  await editing.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(editing).toHaveCount(0)
  await expect(page.getByText('Directrice, Entreprise Z')).toBeVisible()
})

test('the sheet says what comes next and leads to it', async ({ page }) => {
  await enter(page, `/admin/contacts/${ID}`)
  const next = page.getByRole('region', { name: 'À faire avec cette personne' })
  await expect(next.getByRole('heading')).toHaveText('Relancer Camille Martin')
  await expect(next.getByRole('link', { name: 'Préparer la relance' })).toHaveAttribute('href', `/admin/candidatures/${boards.applicationId(1)}/ecrire?contact=${ID}`)
  await page.getByText('D’où vient son adresse').click()
  await expect(page.getByText('C’est écrit en bas de ton premier e-mail.')).toBeVisible()
})

test('the person is exported, then deleted, after a check of the passkey', async ({ page }) => {
  await enter(page, `/admin/contacts/${ID}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Camille Martin')
  await database!.update(sessions).set({ freshAt: new Date(0) })
  await page.getByRole('button', { name: 'Autres actions' }).click()
  await page.getByRole('menuitem', { name: 'Exporter ses données' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('dialog').getByRole('button').first().click()
  const file = await download
  expect(file.suggestedFilename()).toBe('contact-camille-martin.json')
  expect(JSON.parse(await readFile((await file.path())!, 'utf8'))).toMatchObject({ person: { lastName: 'Martin' }, applications: [{ jobTitle: 'Chef de projet IT' }], mails: [{}], letters: [{}] })

  await page.getByRole('button', { name: 'Autres actions' }).click()
  await page.getByRole('menuitem', { name: 'Supprimer le contact' }).click()
  await expect(page.getByRole('dialog', { name: 'Supprimer Camille Martin ?' })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer le contact' }).click()
  await expect(page).toHaveURL('/admin/contacts')
  expect(await database!.$count(contacts, eq(contacts.id, ID))).toBe(0)
})

test('the people of an application are chosen in the book', async ({ page }) => {
  await enter(page, `/admin/candidatures/${boards.applicationId(14)}`)
  await page.getByRole('button', { name: 'Contacts…' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Personne d’autre ne correspond.')).toBeVisible()
  await dialog.getByLabel('Chercher dans tes contacts').fill('martin')
  await dialog.getByRole('button', { name: 'Ajouter Camille Martin' }).click()
  await expect(dialog.getByText('Contact principal')).toBeVisible()
  await dialog.getByLabel('Chercher dans tes contacts').fill('roux')
  await dialog.getByRole('button', { name: 'Ajouter Morgan Roux' }).click()
  await dialog.getByRole('button', { name: 'Rendre principal : Morgan Roux' }).click()
  await dialog.getByRole('button', { name: 'Retirer Camille Martin de la candidature' }).click()
  await expect(dialog.getByRole('list', { name: 'Sur cette candidature' }).getByRole('listitem')).toHaveCount(1)
  await dialog.getByRole('button', { name: 'Fermer' }).click()
  await expect(page.getByRole('link', { name: 'Morgan Roux' })).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`every state is accessible and fits a small phone (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 320, height: 800 })
    await enter(page, '/admin/contacts')
    /**
     * Checks what is on the screen: nothing over its right edge, and no fault found by axe.
     * @param name What is shown, for its picture.
     */
    async function check(name: string) {
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${colorScheme}-${name}.png`, fullPage: true })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
      expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([])
    }
    await expect(page.getByText('17 contacts affichés sur 17')).toBeVisible()
    await check('contacts')
    await page.goto(`/admin/contacts/${ID}`)
    await expect(page.getByText('Contact créé')).toBeVisible()
    await check('contact')
    await page.getByRole('button', { name: 'Autres actions' }).click()
    await page.getByRole('menuitem', { name: 'Modifier la personne' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await check('contact-edit')
    await page.goto('/admin/contacts')
    await page.getByRole('button', { name: 'Nouveau contact' }).click()
    await page.getByRole('dialog').getByText('Ajouter des détails').click()
    await check('contact-new')
    await page.goto(`/admin/candidatures/${boards.applicationId(8)}`)
    await page.getByRole('button', { name: 'Contacts…' }).click()
    await expect(page.getByRole('dialog').getByText('Contact principal')).toBeVisible()
    await check('people')
  })
}
