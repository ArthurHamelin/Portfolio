import { z } from 'zod'
import { PAGE_BOUND } from './cvTailoring'
import { NO_NULL } from './fields'
import { OFFER_BOUND } from './letterDrafting'

// What the route that chooses the tools of a CV accepts (Spec 23). Read by the server alone, like letters.ts.

/** The name of a public site: words and dots, never a number, a name without a dot or one of a private network. */
const PUBLIC_HOST = /^(?=.{4,253}$)(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+(?:[a-z]{2,63}|xn--[a-z\d-]{1,59})$/

/** The endings that only exist on a private network. */
const PRIVATE_ENDING = /\.(?:local|localhost|internal|intranet|lan|home|corp|private|test|example|invalid|arpa|onion)$/

/**
 * Tells whether an address may be given to the web tool of the provider. This server never requests it.
 * @param address The address, as a URL.
 * @returns False with a port, a user, or the name of anything but a public site.
 */
function isPublicPage(address: string): boolean {
  const { hostname, port, username, password, href } = new URL(address)
  return !port && !username && !password && href.length <= PAGE_BOUND && PUBLIC_HOST.test(hostname) && !PRIVATE_ENDING.test(hostname)
}

/** The offer, the address of a page, or both. What follows a `#` means nothing to a site, so it does not leave. */
export const cvChoice = z.strictObject({
  offer: z.string().trim().max(OFFER_BOUND).regex(NO_NULL),
  page: z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(PAGE_BOUND).refine(isPublicPage, 'Not a public page').transform(address => new URL(address).href.replace(/#.*$/, ''))]),
}).refine(({ offer, page }) => offer || page, 'An offer or a page')
