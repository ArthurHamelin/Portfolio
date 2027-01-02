import { expect, test } from './test'
import type { Page } from './test'

// The splash screen of the home page (Spec 24): it is in the first HTML, and leaves once the scene has drawn.
test.use({ locale: 'fr-FR' })

const SPLASH = '.splash'

/**
 * Holds the code of the scene's engine, as a slow network would.
 * @param page The page, before it opens.
 * @returns What lets it through.
 */
async function holdEngine(page: Page): Promise<() => void> {
  const { promise: held, resolve: release } = Promise.withResolvers<null>()
  await page.route(/worker[^/]*\.js/, async (route) => {
    await held
    await route.continue()
  })
  return () => release(null)
}

for (const [width, height] of [[320, 640], [844, 390], [1920, 1080]] as const) {
  test(`hides the page until the scene has drawn, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const release = await holdEngine(page)
    await page.goto('/')
    const splash = page.locator(SPLASH)
    await expect(splash).not.toHaveClass(/splash--leaving/)
    await splash.evaluate(element => Promise.all(element.getAnimations({ subtree: true })
      .filter(({ animationName }: Animation & { animationName?: string }) => animationName === 'splash-cross' || animationName === 'splash-surge')
      .map(animation => animation.finished)))
    await expect(splash.locator('.splash__boat')).toBeInViewport({ ratio: 0.98 })
    await expect(splash.locator('.splash__name')).toBeInViewport({ ratio: 0.98 })
    await expect(page.locator('.path-scene')).toHaveAttribute('data-drawn', 'false')
    release()
    await expect(splash).toHaveCount(0, { timeout: 20_000 })
    await expect(page.locator('.path-scene')).toHaveAttribute('data-drawn', 'true')
    await expect(page.getByRole('button', { name: 'Naviguer' })).toBeVisible()
  })
}

test('the name and the titles never show in a system font', async ({ page }) => {
  const { promise: held, resolve: release } = Promise.withResolvers<null>()
  await page.route(/\.woff2/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  // Drawn: there is no text a font could change.
  await expect(page.locator('.splash__glyph path')).toHaveCount(14)
  await expect(page.locator(SPLASH)).toHaveText('')
  await expect(page.locator('.path-scene')).toHaveAttribute('data-drawn', 'true')
  await expect(page.locator(SPLASH)).not.toHaveClass(/splash--leaving/)
  release(null)
  await expect(page.locator(SPLASH)).toHaveClass(/splash--leaving/)
  expect(await page.evaluate(() => [...document.fonts].find(font => font.family.includes('Chewy'))?.status)).toBe('loaded')
})

test('leaves by itself when the scene cannot start', async ({ page }) => {
  await page.route(/worker[^/]*\.js/, route => route.abort())
  await page.goto('/')
  await expect(page.locator(SPLASH)).toHaveCount(0, { timeout: 10_000 })
  await expect(page.locator('h1')).toBeInViewport()
  await expect(page.locator('.path-scene__sail')).toHaveAttribute('inert')
})

test('leaves by itself when no script comes', async ({ page }) => {
  await page.route(/\/_nuxt\/.*\.js/, route => route.abort())
  await page.goto('/')
  await expect(page.locator(SPLASH)).toBeVisible()
  await expect(page.locator(SPLASH)).toBeHidden({ timeout: 10_000 })
})

test('is not on the other pages', async ({ page }) => {
  await page.goto('/mentions-legales')
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('.splash, .page-wave')).toHaveCount(0)
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('the splash screen leaves without a movement', async ({ page }) => {
    await page.addInitScript(() => {
      const phases: string[] = []
      Object.assign(window, { phases })
      new MutationObserver(() => phases.push(document.querySelector('.splash')?.className ?? 'none'))
        .observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
    })
    await page.goto('/')
    await expect(page.locator(SPLASH)).toBeVisible()
    await expect(page.locator(SPLASH)).toHaveCount(0, { timeout: 20_000 })
    expect(await page.evaluate(() => (window as unknown as { phases: string[] }).phases.some(phase => phase.includes('leaving')))).toBe(false)
  })
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the page shows at once, without a control that would never work', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(SPLASH)).toBeHidden()
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.locator('.path-scene__sail')).toBeHidden()
    await expect(page.locator('.step-card').first()).toBeAttached()
  })
})
