import { createHmac, timingSafeEqual } from 'node:crypto'
import { createError, getCookie, setCookie, useRuntimeConfig } from 'nuxt/server'
import type { RequestEvent } from 'nuxt/server'

/** One minute, in milliseconds. */
const MINUTE = 60_000

/**
 * How long a waking serves every stranger. A minute leaves time for the two requests of a sign-in, and adds little to the
 * five minutes Scaleway bills after the last query.
 */
const WAKING_LENGTH = MINUTE

/** How many wakings strangers can use in a row, and how long one takes to come back. */
const WAKINGS = 6
const WAKING_RETURN = 120 * MINUTE

/** The cookie of a browser that signed in once, and how long it lasts, in seconds: a year. */
const KNOWN_BROWSER = '__Host-known-browser'
const KNOWN_BROWSER_LENGTH = 365 * 24 * 3600

/** What is left to strangers, in this instance: the wakings at a moment, and the end of the one under way. */
const budget = { wakings: WAKINGS, at: 0, openUntil: 0 }

/**
 * The value of the cookie. The same for every browser: it opens nothing, it only spares one what
 * strangers use up.
 * @returns The value, which nobody can make without the secret of the site.
 */
const knownBrowserValue = (): string => createHmac('sha256', useRuntimeConfig().appSecret).update('known-browser').digest('base64url')

/**
 * Remembers that somebody signed in with this browser.
 * @param event The request.
 */
export function rememberBrowser(event: RequestEvent): void {
  setCookie(event, KNOWN_BROWSER, knownBrowserValue(), { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: KNOWN_BROWSER_LENGTH })
}

/**
 * Tells whether a request carries the cookie of a browser that signed in within the year.
 * @param event The request.
 * @returns True for the value the site wrote, and no other.
 */
export function hasKnownBrowserCookie(event: RequestEvent): boolean {
  const sent = Buffer.from(getCookie(event, KNOWN_BROWSER) ?? '')
  const expected = Buffer.from(knownBrowserValue())
  return sent.length === expected.length && timingSafeEqual(sent, expected)
}

/**
 * Tells whether somebody signed in with this browser, without asking the database.
 * @param event The request.
 * @returns True for a year after a sign-in, and while a session is open.
 */
async function isBrowserKnown(event: RequestEvent): Promise<boolean> {
  if (hasKnownBrowserCookie(event)) return true
  // The session cookie is sealed: its content was written by the site. Read only when there is one, or an empty one is sent.
  return Boolean(getCookie(event, useRuntimeConfig().session.name ?? '') && (await getUserSession(event)).user?.sessionId)
}

/**
 * Takes what a stranger's request needs of the budget.
 * @param now The current moment.
 * @returns False when nothing is left.
 */
function takeWaking(now: number): boolean {
  if (now < budget.openUntil) return true
  budget.wakings = Math.min(WAKINGS, budget.wakings + (now - budget.at) / WAKING_RETURN)
  budget.at = now
  if (budget.wakings < 1) return false
  budget.wakings--
  budget.openUntil = now + WAKING_LENGTH
  return true
}

/**
 * Bounds what strangers can make the database cost (Spec 21, “Abuse and cost”). Each waking is billed, and the limits by
 * address do not stop slow requests sent from anywhere. A browser that signed in once is never held back by them.
 * @param event A request that reaches the database without a session.
 */
export async function requireDatabaseBudget(event: RequestEvent): Promise<void> {
  if (await isBrowserKnown(event) || takeWaking(Date.now())) return
  console.warn('[admin] the database budget of strangers is used up')
  throw createError({ status: 429, message: 'Too many requests' })
}
