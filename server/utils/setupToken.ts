import { createHash, timingSafeEqual } from 'node:crypto'
import { createError, useRuntimeConfig } from 'nuxt/server'
import type { RequestEvent } from 'nuxt/server'
import { isSetupTokenUsed } from '../repositories/passkeys'
import { isAreaOpen } from './areaRequest'
import { hasTooManyRefusals, writeAudit } from './audit'

/** The shortest setup token accepted: 32 random bytes in base64url. */
const TOKEN_LENGTH = 43

/**
 * The hash under which a token is compared and kept: always 32 bytes, whatever was sent.
 * @param token The token.
 * @returns Its SHA-256 hash. The token is random, so its hash needs no key.
 */
const hashOf = (token: string): Buffer => createHash('sha256').update(token).digest()

/**
 * Whether a setup token is set, used or not. Without the database, which the page of the setup must not wake for strangers.
 * @returns False once Arthur took the secret out.
 */
export const isSetupTokenSet = (): boolean => isAreaOpen() && useRuntimeConfig().adminSetupToken.length >= TOKEN_LENGTH

/**
 * Whether a token is the one that is set, in constant time and without the database.
 * @param token The token typed on the setup screen.
 * @returns True even once it was used.
 */
export const isSetupToken = (token: string): boolean => isSetupTokenSet() && timingSafeEqual(hashOf(token), hashOf(useRuntimeConfig().adminSetupToken))

/**
 * Whether the first passkey, or the one of a recovery, can be registered: a setup token is set and was never used.
 * @returns False once a passkey is saved, even while the secret is still set.
 */
const isSetupOpen = async (): Promise<boolean> =>
  isSetupTokenSet() && !await isSetupTokenUsed(hashOf(useRuntimeConfig().adminSetupToken).toString('hex'))

/**
 * Checks the setup token a request carries (Spec 21, flow 1). Answers 404 when no setup is expected.
 * @param event The request.
 * @param token The token typed on the setup screen.
 * @returns The hash to keep as used once the passkey is saved.
 */
export async function requireSetupToken(event: RequestEvent, token: string): Promise<string> {
  if (!await isSetupOpen()) throw createError({ status: 404, message: 'Not found' })
  if (!isSetupToken(token)) {
    if (!await hasTooManyRefusals(['setup.used'])) await writeAudit(event, 'setup.used', undefined, 'refused')
    throw createError({ status: 401, message: 'Unauthorized' })
  }
  return hashOf(token).toString('hex')
}
