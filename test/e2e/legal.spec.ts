import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydrated'

// Spec 17 / issue 40: the legal notice, its own page in each language, not indexed; the phone number lives there only.
test.use({ locale: 'fr-FR' })

const phone = /06\s?81\s?52\s?14\s?72/

test('the footer leads to the legal notice, which is not indexed and holds the phone number', async ({ page }) => {
  await gotoHydrated(page, '/')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Mentions légales' }).click()
  await expect(page).toHaveURL(/\/mentions-legales$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Mentions légales' })).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await expect(page.getByRole('heading', { level: 2, name: 'Éditeur du site' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Hébergeur' })).toBeVisible()
  await expect(page.locator('main')).toContainText(phone)
})

test('the phone number is nowhere else on the site', async ({ request }) => {
  for (const path of ['/', '/en']) {
    const html = await (await request.get(path)).text()
    expect(html, path).not.toMatch(phone)
  }
})

test('the English page has its own address and the cookie card its anchor', async ({ page }) => {
  await gotoHydrated(page, '/en/legal-notice')
  await expect(page.getByRole('heading', { level: 1, name: 'Legal notice' })).toBeVisible()
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Personal data and cookies' }).click()
  await expect(page).toHaveURL(/#cookies$/)
  await expect(page.locator('#cookies')).toBeInViewport()
  await expect(page.getByText('lang', { exact: true })).toBeVisible()
})

test('the header and the page lead back to the home sections', async ({ page }) => {
  await gotoHydrated(page, '/mentions-legales')
  await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Projets' })).toHaveAttribute('href', '/#projects')
  await page.getByRole('link', { name: 'Retour à l’accueil' }).click()
  await expect(page).toHaveURL(/\/$/)
})

for (const { path, contents, title, id, says } of [
  { path: '/mentions-legales', contents: 'Sur cette page', title: 'La mesure d’audience avec Umami', id: '#audience', says: 'Global Privacy Control' },
  { path: '/mentions-legales', contents: 'Sur cette page', title: 'L’intelligence artificielle', id: '#ai', says: 'Claude' },
  { path: '/en/legal-notice', contents: 'On this page', title: 'Audience measurement with Umami', id: '#audience', says: 'Global Privacy Control' },
  { path: '/en/legal-notice', contents: 'On this page', title: 'Artificial intelligence', id: '#ai', says: 'Claude' },
]) {
  test(`${path} has the section “${title}”`, async ({ page }) => {
    await gotoHydrated(page, path)
    await page.getByRole('navigation', { name: contents }).getByRole('link', { name: title }).click()
    await expect(page.getByRole('region', { name: title })).toContainText(says)
    await expect(page.locator(id)).toBeInViewport()
  })
}
