import type { Page } from '@playwright/test'

/** What the tests read of the Nuxt app, from the element Vue has mounted it on. */
interface MountedApp {
  __vue_app__?: { config: { globalProperties: { $nuxt: { isHydrating?: boolean, payload: { state: Record<string, unknown> } } } } }
}

/**
 * Opens a page and waits until Vue has mounted the app, so controls answer. The splash screen (Spec 24) is taken away at
 * once: waiting for its end in each of hundreds of tests took the CI job past its limit. Its own tests use `page.goto`.
 * @param page The Playwright page.
 * @param url The path to open.
 */
export async function gotoHydrated(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => {
    const nuxt = (document.querySelector('#__nuxt') as MountedApp | null)?.__vue_app__?.config.globalProperties.$nuxt
    // While the page hydrates, a change of page raises no wave (app/middleware/page-wave.global.ts).
    if (!nuxt || nuxt.isHydrating) return false
    // The phase of usePageWave.
    nuxt.payload.state['$spage-wave'] = null
    return true
  })
  await page.locator('.splash, .page-wave').waitFor({ state: 'detached' })
}
