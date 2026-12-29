import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Database } from '../../server/database/client'
import { enter, plugAuthenticator, prepareAdminDatabase } from './adminArea'

// A CV made for one offer (Spec 23, #389). The model never answers here: what the route does is in test/server/cvChoice.test.ts.

let database: Database | null

test.beforeEach(async ({ page }) => {
  database = await prepareAdminDatabase()
  test.skip(!database, 'no PostgreSQL on this machine: docker compose up -d')
  await plugAuthenticator(page)
  // The dialog of the browser would hold the page.
  await page.addInitScript(() => (window.print = () => document.documentElement.setAttribute('data-printed', 'yes')))
})

test.afterEach(async () => {
  await database?.$client.end()
})

const PRINT = 'Imprimer ou enregistrer en PDF'

/**
 * Lists what axe finds on the page.
 * @param page The page.
 * @returns The rules broken, with their elements.
 */
const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze())
  .violations.map(violation => `${violation.id}: ${violation.nodes.map(node => node.target.join(' ')).join(', ')}`)

test('the model chooses the tools, he corrects them, and the CV prints with those only', async ({ page }) => {
  const asked: unknown[] = []
  await page.route('**/api/admin/cvs/choice', async (route) => {
    asked.push(route.request().postDataJSON())
    if (asked.length === 1) return route.fulfill({ status: 422, json: { data: { refusal: 'page' } } })
    await route.fulfill({ json: { tools: ['typescript', 'nuxt', 'postgresql'], isPageRead: false } })
  })
  await enter(page, '/admin/cv')
  await page.getByRole('link', { name: 'Adapter à une offre' }).click()
  await expect(page.getByRole('heading', { name: 'CV pour une offre' })).toBeVisible()
  const choose = page.getByRole('button', { name: 'Choisir les technos' })
  await choose.click()
  await expect(page.getByRole('alert')).toContainText('Donne une adresse')
  expect(asked).toEqual([])

  await page.getByLabel('Adresse de l’offre').fill('entreprise-a.fr/offres/12')
  await choose.click()
  await expect(page.getByRole('alert')).toContainText('n’a pas pu être lue')
  await page.getByLabel('Texte de l’offre').fill('Un poste de développeur Nuxt.')
  await choose.click()
  await expect(page.getByRole('status').filter({ hasText: '3 technos choisies' })).toContainText('le choix vient du texte')
  expect(asked[1]).toEqual({ offer: 'Un poste de développeur Nuxt.', page: 'https://entreprise-a.fr/offres/12' })

  // His correction shows at once in the preview.
  const side = page.locator('.cv-side')
  await expect(side).toContainText('PostgreSQL')
  await page.getByRole('checkbox', { name: 'PostgreSQL' }).uncheck()
  await expect(side).not.toContainText('PostgreSQL')
  await expect(side).toContainText('Nuxt')

  await page.getByRole('button', { name: PRINT }).click()
  await expect(page).toHaveURL(/\/admin\/cv\/imprimer\?/)
  await expect(page.locator('html[data-printed]')).toHaveCount(1)
  await expect(page).toHaveTitle('arthur-hamelin-cv-fr')
  await expect(page.locator('.paper')).toHaveCount(1)
  // PostgreSQL is also a keyword of a step, and Docker a tool of a project: both are left out there too.
  await expect(page.locator('.cv')).toContainText('TypeScript')
  for (const tool of ['PostgreSQL', 'Docker', 'AdonisJS']) await expect(page.locator('.cv .cv-side, .cv .cv-project, .cv .cv-keys').filter({ hasText: tool })).toHaveCount(0)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button', { name: PRINT })).toBeHidden()
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1')
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
  await page.emulateMedia({ media: null })

  // Coming back finds the choice again.
  await page.getByRole('link', { name: 'Revenir au choix' }).click()
  await expect(page.getByRole('checkbox', { name: 'Nuxt', exact: true })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'PostgreSQL', includeHidden: true })).not.toBeChecked()
})

test('a one-page CV with too many tools cannot be printed, the full one can', async ({ page }) => {
  await enter(page, '/admin/cv/offre')
  await expect(page.locator('.cv[data-state=ready]')).toHaveCount(1)
  const print = page.getByRole('button', { name: PRINT })
  await expect(print).toHaveAttribute('aria-disabled', 'false')
  // Every tool: far more than a page holds.
  await page.evaluate(async () => {
    for (const box of document.querySelectorAll<HTMLInputElement>('.offer__tool input:not(:checked)')) {
      box.click()
      // Each tick is read from the last drawing of the list.
      await new Promise(resolve => setTimeout(resolve))
    }
  })
  await expect(page.getByRole('alert')).toContainText('Le CV dépasse d’une page')
  await expect(print).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('button', { name: 'Complet' }).click()
  await expect(print).toHaveAttribute('aria-disabled', 'false')
})

test('a refused key takes the model away, says why, and leaves the rest', async ({ page }) => {
  await page.route('**/api/admin/cvs/content', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...await response.json(), modelKey: 'refused', today: null } })
  })
  await page.route('**/api/admin/dashboard', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...await response.json(), isModelKeyRefused: true } })
  })
  await enter(page, '/admin')
  await expect(page.getByRole('alert')).toContainText('L’IA est coupée')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/key-dashboard.png` })
  await page.goto('/admin/cv/offre')
  await expect(page.getByRole('alert')).toContainText('L’IA est coupée')
  await expect(page.getByRole('button', { name: 'Choisir les technos' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: PRINT })).toHaveAttribute('aria-disabled', 'false')
  expect(await violations(page)).toEqual([])
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/key-cv.png` })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the screen has no axe violation in the ${colorScheme} theme, and fits a phone`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await enter(page, '/admin/cv/offre')
    await expect(page.locator('.cv[data-state=ready]')).toHaveCount(1)
    expect(await violations(page)).toEqual([])
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/offer-${colorScheme}.png`, fullPage: true })
    await page.setViewportSize({ width: 390, height: 844 })
    expect(await violations(page)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/offer-${colorScheme}-phone.png`, fullPage: true })
  })
}
