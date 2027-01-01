import { afterEach, describe, expect, it } from 'vitest'
import adminGuard from '../../server/middleware/admin'
import objectionGuard from '../../server/middleware/objection'
import { browserLabel, clientAddress } from '../../server/utils/clientAddress'
import { Browser } from './areaRequests'
import { runtimeConfig } from './runtimeConfig'
import { openBrowser, useAreaDatabase } from './signedIn'

// What stands before the routes and the pages of the private area (Spec 21, “Access control”).

useAreaDatabase()

/**
 * Asks for an address, as a browser that opens it.
 * @param browser The browser.
 * @param path The path.
 * @param guard The middleware asked.
 * @returns The status the visitor gets, unless something else answers.
 */
const statusOf = async (browser: Browser, path: string, guard = adminGuard) => (await browser.call(guard as never, { method: 'GET', path })).status

// A test may change the configuration: the next one gets it back.
const { adminSetupToken, suppressionKey, appSecret } = runtimeConfig
afterEach(() => Object.assign(runtimeConfig, { adminSetupToken, suppressionKey, appSecret }))

describe('the guard of the private area', () => {
  it('lets the rest of the site through', async () => {
    for (const path of ['/', '/en', '/administration']) expect(await statusOf(new Browser(), path), path).toBe(200)
  })

  it('refuses a route without a session, whether it exists or not, but for the sign-in', async () => {
    for (const path of ['/api/admin/contacts', '/api/admin/nothing', '/API/admin/contacts']) expect(await statusOf(new Browser(), path), path).toBe(401)
    expect(await statusOf(new Browser(), '/api/admin/auth/authenticate')).toBe(200)
    expect(await statusOf(await openBrowser(), '/api/admin/contacts')).toBe(200)
  })

  it('gives a page the status of a refusal without a session, and hides another spelling', async () => {
    expect(await statusOf(new Browser(), '/admin/contacts')).toBe(401)
    expect(await statusOf(await openBrowser(), '/admin/contacts')).toBe(200)
    for (const path of ['/Admin', '//admin', '/en/admin']) expect(await statusOf(await openBrowser(), path), path).toBe(404)
  })

  it('shows the setup page only while its token can be used', async () => {
    expect(await statusOf(new Browser(), '/admin/setup')).toBe(404)
    runtimeConfig.adminSetupToken = 'x'.repeat(43)
    expect(await statusOf(new Browser(), '/admin/setup')).toBe(401)
  })

  it('answers that nothing is there while the area is off', async () => {
    runtimeConfig.suppressionKey = ''
    for (const path of ['/admin', '/api/admin/contacts']) expect(await statusOf(new Browser(), path), path).toBe(404)
  })
})

describe('the guard of the objection page', () => {
  it('lets the exact address through, in both languages', async () => {
    for (const path of ['/', '/opposition/a-token', '/en/opposition/a_token']) expect(await statusOf(new Browser(), path, objectionGuard), path).toBe(200)
  })

  it('hides another spelling, and the page itself while the area is off', async () => {
    for (const path of ['/Opposition/a-token', '/fr/opposition/a-token', '/opposition', '/opposition/a/b']) expect(await statusOf(new Browser(), path, objectionGuard), path).toBe(404)
    runtimeConfig.appSecret = ''
    expect(await statusOf(new Browser(), '/opposition/a-token', objectionGuard)).toBe(404)
  })
})

describe('who asks', () => {
  /**
   * Makes a request with some headers.
   * @param headers The headers.
   * @returns The request.
   */
  const request = (headers: Record<string, string>) => ({ req: { headers: new Headers(headers) } }) as never

  it.each([
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537 Edg/140', 'Edge sur Windows'],
    ['Mozilla/5.0 (iPhone) CriOS/140 Mobile Safari/604', 'Chrome sur iPhone'],
    ['Mozilla/5.0 (X11; Linux) Gecko Firefox/140', 'Firefox sur Linux'],
    ['curl/8', 'Navigateur inconnu'],
    ['', 'Navigateur inconnu'],
  ])('is named by its browser and its device: %s', (agent, label) => expect(browserLabel(request(agent ? { 'user-agent': agent } : {}))).toBe(label))

  it('is known by the address the proxy gives, or not at all', () => {
    expect(clientAddress(request({ 'x-real-ip': '192.0.2.7' }))).toBe('192.0.2.7')
    expect(clientAddress(request({}))).toBe('unknown')
  })
})
