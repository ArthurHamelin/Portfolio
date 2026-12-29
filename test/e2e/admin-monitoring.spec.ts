import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { HealthReport } from '../../shared/monitoring'
import { ADMIN_ENVIRONMENT, prepareAdminDatabase } from './adminArea'

// The monitoring screen (Spec 21, “Monitoring”). What the route checks is in test/server/monitoring.test.ts. The Anthropic key
// of the tests is made up, so the reports are answered here, but for the secret.

const SECRET = ADMIN_ENVIRONMENT.NUXT_MONITORING_SECRET

/** A report with one service of each state. */
const REPORT: HealthReport = {
  isHealthy: false,
  checkedAt: '2026-12-29T18:00:00.000Z',
  services: [
    { service: 'database', state: 'ok', milliseconds: 1240, reason: null },
    { service: 'mail', state: 'ok', milliseconds: 180, reason: null },
    { service: 'model', state: 'failed', milliseconds: 210, reason: 'REFUSED' },
    { service: 'analytics', state: 'off', milliseconds: null, reason: null },
  ],
}

test('the secret opens the real state of the services, and a wrong one does not', async ({ page }) => {
  const database = await prepareAdminDatabase()
  test.skip(!database, 'no PostgreSQL on this machine: docker compose up -d')
  await database!.$client.end()
  await page.goto('/monitoring')
  await page.getByLabel('Secret de monitoring').fill('a guess')
  await page.getByRole('button', { name: 'Vérifier les services' }).click()
  await expect(page.getByRole('alert')).toHaveText('Ce secret n’est pas le bon.')
  await page.getByLabel('Secret de monitoring').fill(SECRET)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('listitem').filter({ hasText: 'Base de données' })).toContainText('En marche')
  // Nothing of the secret is left behind.
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href]))).not.toContain(SECRET)
  await page.reload()
  await expect(page.getByLabel('Secret de monitoring')).toHaveValue('')
})

test('the page has its headers, and exists only with its secret', async ({ request }) => {
  const answer = await request.get('/monitoring')
  expect(answer.status()).toBe(200)
  const headers = answer.headers()
  expect(headers['cache-control']).toBe('no-store')
  expect(headers['x-robots-tag']).toContain('noindex')
  expect(headers['referrer-policy']).toBe('no-referrer')
  expect(headers['content-security-policy']).toMatch(/connect-src 'self'(;|$)/)
  expect((await request.get('/api/monitoring')).status()).toBe(401)
  for (const path of ['/Monitoring', '/en/monitoring', '/monitoring/other', 'http://localhost:4174/monitoring', 'http://localhost:4174/api/monitoring']) expect((await request.get(path)).status(), path).toBe(404)
  const index = await (await request.get('/sitemap_index.xml')).text()
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, address]) => new URL(address!).pathname)
  expect(maps.length).toBeGreaterThan(0)
  for (const map of maps) expect(await (await request.get(map)).text(), map).not.toContain('/monitoring')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`in the ${colorScheme} theme`, () => {
    test.use({ colorScheme, viewport: { width: 320, height: 700 } })

    test('a failure is said in words, and axe and a narrow screen find nothing to say', async ({ page }) => {
      await page.route('/api/monitoring?database=true', route => route.fulfill({ status: 503, json: REPORT }))
      await page.goto('/monitoring')
      const violations: string[] = []
      for (const step of ['closed', 'open']) {
        if (step === 'open') {
          await page.getByLabel('Secret de monitoring').fill(SECRET)
          await page.getByRole('button', { name: 'Vérifier les services' }).click()
          await expect(page.getByRole('status').filter({ hasText: 'Un service ne répond pas.' })).toBeVisible()
          await expect(page.getByRole('listitem').filter({ hasText: 'IA (Anthropic)' })).toContainText('Code REFUSED')
        }
        else await expect(page.getByLabel('Secret de monitoring')).toBeVisible()
        const { violations: found } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
        violations.push(...found.map(({ id, nodes }) => `${step} ${id}: ${nodes.map(node => node.target.join(' ')).join(', ')}`))
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
      }
      expect(violations).toEqual([])
    })
  })
}
