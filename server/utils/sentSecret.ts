import { createHash, timingSafeEqual } from 'node:crypto'
import { getRequestHeader } from 'nuxt/server'
import type { RequestEvent } from 'nuxt/server'

/** The shortest secret accepted: 32 random bytes in base64url. */
const SECRET_LENGTH = 43

/**
 * The hash under which a secret is compared: always 32 bytes, whatever was sent.
 * @param secret The secret.
 * @returns Its SHA-256 hash.
 */
const hashOf = (secret: string): Buffer => createHash('sha256').update(secret).digest()

/**
 * Tells whether a secret of the configuration can protect a route.
 * @param secret The secret.
 * @returns False when it is not set, or short enough to be guessed.
 */
export const isStrongSecret = (secret: string): boolean => secret.length >= SECRET_LENGTH

/**
 * Tells whether a request carries a secret, in its header `Authorization: Bearer`.
 * @param event The request.
 * @param secret The secret expected.
 * @returns False too when the secret is not set or too short: nobody can then call the route.
 */
export function carriesSecret(event: RequestEvent, secret: string): boolean {
  const sent = getRequestHeader(event, 'authorization') ?? ''
  return isStrongSecret(secret) && timingSafeEqual(hashOf(sent), hashOf(`Bearer ${secret}`))
}
