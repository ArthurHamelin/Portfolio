import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydrated'

// French, as the visitors the site expects: the root page then needs no redirect.
test.use({ locale: 'fr-FR' })

// The about section (#35, Spec 08): photo carousel, a few lines, five interest cards, the DJ card linking to its step.
test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the cards and the DJ links are readable in the static HTML', async ({ page }) => {
    await page.goto('/')
    const section = page.locator('#about')
    await expect(section.getByRole('heading', { level: 2 })).toHaveText('En dehors du code et de la gestion de projet')
    await expect(section.locator('h3')).toHaveText(['Voile', 'Sports de combat', 'Escalade', 'Entrepreneuriat', 'Aux platines'])
    await expect(section.getByRole('link', { name: 'Voir cette étape dans le parcours' })).toHaveAttribute('href', /[?&]step=dj\b/)
    await expect(section.getByRole('link', { name: /^Instagram.: @la_couleuvre_night ?, nouvel onglet$/ })).toHaveAttribute('target', '_blank')
  })
})

test('the carousel moves with its buttons and tells its position', async ({ page }) => {
  await gotoHydrated(page, '/')
  const carousel = page.locator('#about').getByRole('group', { name: 'Photos d’Arthur' })
  const next = carousel.getByRole('button', { name: 'Photo suivante' })
  const previous = carousel.getByRole('button', { name: 'Photo précédente' })
  const count = carousel.locator('.carousel__count')
  await next.scrollIntoViewIfNeeded()
  // The five photos of content/interests.yaml.
  await expect(count).toContainText('1 / 5')
  await expect(previous).toHaveAttribute('aria-disabled', 'true')
  await next.focus()
  for (const position of [2, 3, 4, 5]) {
    await page.keyboard.press('Enter')
    await expect(count).toContainText(`${position} / 5`)
  }
  await expect(next).toHaveAttribute('aria-disabled', 'true')
  await previous.click()
  await expect(count).toContainText('4 / 5')
})

test('the carousel counts every press, even while it still slides', async ({ page }) => {
  await gotoHydrated(page, '/')
  const carousel = page.locator('#about').getByRole('group', { name: 'Photos d’Arthur' })
  const next = carousel.getByRole('button', { name: 'Photo suivante' })
  const count = carousel.locator('.carousel__count')
  await next.scrollIntoViewIfNeeded()
  await next.focus()
  // In WebKit it is the focus that scrolls the page, a moment later, and a press before then cancels it: the strip
  // would slide out of sight.
  await expect(next).toBeInViewport()
  // The first press hydrates the section (Spec 18): the fast ones come after it.
  await page.keyboard.press('Enter')
  await expect(count).toContainText('2 / 5')
  for (let press = 0; press < 3; press++) {
    // Long enough for the slide to have begun, too short for it to have ended.
    await page.waitForTimeout(60)
    await page.keyboard.press('Enter')
  }
  await expect(count).toContainText('5 / 5')
  await expect(carousel.locator('.carousel__slide').last()).toBeInViewport({ ratio: 0.9 })
})

test('the DJ card opens its step of the path', async ({ page }) => {
  await gotoHydrated(page, '/')
  const link = page.locator('#about').getByRole('link', { name: 'Voir cette étape dans le parcours' })
  await link.scrollIntoViewIfNeeded()
  await link.click()
  await expect(page).toHaveURL(/[?&]step=dj\b/)
  await expect(page.getByRole('dialog')).toBeVisible()
})
