import { test as base } from '@playwright/test'
import type { Page } from '@playwright/test'
import { CoverageReport } from 'monocart-coverage-reports'
import { coverageOptions } from '../code-coverage/options'

export { expect } from '@playwright/test'
export type { APIRequestContext, Page } from '@playwright/test'

type Entries = Awaited<ReturnType<Page['coverage']['stopJSCoverage']>>

/**
 * Notes the code a page runs. The browser forgets what a document ran once another replaces it, so what it counted is
 * taken before every load the test asks for.
 * @param page The page.
 * @returns What ends the count and gives, for each document, the files it ran.
 */
async function noteCode(page: Page): Promise<() => Promise<Entries[]>> {
  const documents: Entries[] = []
  /**
   * Keeps what the present document ran, and stops counting.
   * @returns Once it is kept.
   */
  const take = async () => void documents.push(await page.coverage.stopJSCoverage())
  /**
   * Starts counting.
   * @returns Once the browser counts.
   */
  const start = () => page.coverage.startJSCoverage({ resetOnNavigation: false })
  await start()
  for (const name of ['goto', 'reload'] as const) {
    const load = page[name].bind(page) as (...options: unknown[]) => Promise<never>
    page[name] = async (...options: unknown[]) => {
      await take()
      await start()
      return load(...options)
    }
  }
  return async () => {
    await take()
    return documents
  }
}

/** Playwright's test, whose page also notes the code it runs when the coverage is measured (COVERAGE=true, Spec 18). */
export const test = base.extend({
  page: async ({ page, browserName, javaScriptEnabled }, use) => {
    // Only Chromium counts what it runs, and there is nothing to count without JavaScript.
    if (process.env.COVERAGE !== 'true' || browserName !== 'chromium' || !javaScriptEnabled) return use(page)
    const end = await noteCode(page)
    await use(page)
    const report = new CoverageReport(coverageOptions('e2e'))
    for (const entries of await end()) {
      const site = entries.filter(({ url }) => url.includes('/_nuxt/'))
      if (site.length) await report.add(site)
    }
  },
})
