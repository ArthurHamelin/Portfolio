import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { auditLog, authChallenges } from '../../server/database/schema'
import { codeAt, codeStep } from '../../server/utils/oneTimeCode'
import { Browser } from './areaRequests'
import { runtimeConfig } from './runtimeConfig'
import { area, openBrowser, useAreaDatabase } from './signedIn'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

useAreaDatabase()

/** The sign-in by passkey. */
let authenticate: (event: never) => unknown
beforeAll(async () => {
  authenticate = (await import('../../server/api/admin/auth/authenticate.post')).default
})

/**
 * Asks for a challenge, the one request of a stranger that writes to the database.
 * @param browser The browser.
 * @returns The status.
 */
const ask = async (browser = new Browser()) => (await browser.call(authenticate, { body: { verify: false } })).status

/** Lets strangers wake the database as often as they can. */
async function useBudgetUp(): Promise<void> {
  for (let waking = 0; waking < 6; waking++) {
    expect(await ask()).toBe(200)
    vi.advanceTimersByTime(MINUTE)
  }
}

// First, at the real time: the database dates the entries by its own clock.
describe('the log', () => {
  it('stops growing with the refusals of passkeys after a hundred in an hour', async () => {
    const answer = { body: { verify: true, attemptId: 'unknown', response: { id: 'unknown' } } }
    const { database } = area.test
    expect((await new Browser().call(authenticate, answer)).status).toBe(401)
    expect(await database.$count(auditLog)).toBe(1)
    await database.insert(auditLog).values(Array.from({ length: 99 }, () => ({ action: 'session.opened', result: 'refused' as const })))
    expect((await new Browser().call(authenticate, answer)).status).toBe(401)
    expect(await database.$count(auditLog)).toBe(100)
  })
})

describe('the database budget of strangers', () => {
  let day = Date.now()

  beforeEach(() => {
    // A day later each time: the budget is full again.
    day += 24 * HOUR
    vi.useFakeTimers({ toFake: ['Date'], now: day })
  })
  afterEach(() => {
    day = Date.now()
    vi.useRealTimers()
  })

  it('serves everybody for a minute, six times, then refuses without a query', async () => {
    expect(await ask()).toBe(200)
    vi.advanceTimersByTime(MINUTE - 1)
    expect(await ask()).toBe(200)
    vi.advanceTimersByTime(1)
    for (let waking = 0; waking < 5; waking++) {
      expect(await ask()).toBe(200)
      vi.advanceTimersByTime(MINUTE)
    }
    const challenges = await area.test.database.$count(authChallenges)
    expect(await ask()).toBe(429)
    expect(await area.test.database.$count(authChallenges)).toBe(challenges)
  })

  it('comes back one waking every two hours, six at most', async () => {
    await useBudgetUp()
    expect(await ask()).toBe(429)
    vi.advanceTimersByTime(2 * HOUR)
    expect(await ask()).toBe(200)
    vi.advanceTimersByTime(MINUTE)
    expect(await ask()).toBe(429)
    vi.advanceTimersByTime(240 * HOUR)
    await useBudgetUp()
    expect(await ask()).toBe(429)
  })

  it('never holds back a browser that signed in once, nor one that is signed in', async () => {
    const browser = await openBrowser()
    await useBudgetUp()
    expect(await ask(browser)).toBe(200)
    const known = new Browser()
    known.cookie = browser.cookie.split('; ').find(cookie => cookie.startsWith('__Host-known-browser='))!
    expect(await ask(known)).toBe(200)
    const signedIn = new Browser()
    signedIn.cookie = browser.cookie.split('; ').find(cookie => cookie.startsWith('__Host-session='))!
    expect(await ask(signedIn)).toBe(200)
    for (const forged of ['__Host-known-browser=yes', '__Host-session=forged']) {
      const stranger = new Browser()
      stranger.cookie = forged
      expect(await ask(stranger)).toBe(429)
    }
  })

  it('never holds up the setup token, and remembers its browser', async () => {
    const { default: register } = await import('../../server/api/admin/auth/register-password.post')
    const body = { password: 'un long mot de passe', code: '000000', key: 'A'.repeat(32) }
    runtimeConfig.adminSetupToken = 'x'.repeat(43)
    await useBudgetUp()
    expect((await new Browser().call(register, { body: { ...body, setupToken: 'y'.repeat(43) } })).status).toBe(429)
    const code = codeAt(body.key, codeStep(Date.now()))
    const browser = new Browser()
    expect((await browser.call(register, { body: { ...body, code, setupToken: runtimeConfig.adminSetupToken } })).status).toBe(200)
    runtimeConfig.adminSetupToken = ''
    expect(await ask(browser)).toBe(200)
  })

  it('is not spent by a request that cannot succeed', async () => {
    for (let request = 0; request < 10; request++) {
      expect((await new Browser().call(authenticate, { body: { verify: 'maybe' } })).status).toBe(400)
      vi.advanceTimersByTime(MINUTE)
    }
    await useBudgetUp()
  })
})
