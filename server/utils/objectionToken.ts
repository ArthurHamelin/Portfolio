import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { useRuntimeConfig } from 'nuxt/server'

/** The length of the part of a token that belongs to a person: 256 bits. The links sent before 2.0.1 hold nothing else. */
const PERSON_LENGTH = 43

/** The length of the part that follows: 132 bits, which prove that the site made the token. */
const PROOF_LENGTH = 22

/**
 * Computes one part of a token.
 * @param text What it is made from.
 * @returns A keyed hash, which nobody can make without the secret.
 */
const keyedHash = (text: string): string => createHmac('sha256', useRuntimeConfig().suppressionKey).update(text).digest('base64url')

/**
 * Computes the proof that goes with the part of a person.
 * @param person The first part of a token.
 * @returns The second part.
 */
const proofOf = (person: string): string => keyedHash(`objection-proof:${person}`).slice(0, PROOF_LENGTH)

/**
 * Writes a token as the database keeps it, so that a leaked database gives no working link. The proof is left out: a link
 * sent without one leads to the same person.
 * @param token The token of an objection link.
 * @returns Its hash, in hexadecimal.
 */
export const hashedObjectionToken = (token: string): string => createHash('sha256').update(token.slice(0, PERSON_LENGTH)).digest('hex')

/**
 * Computes the token of a person's objection link (Spec 22). It comes from a secret key and is not drawn at random: the
 * database keeps only its hash, written with the sending, and every e-mail to the same person carries the same working link.
 * @param contactId The contact's id.
 * @returns The token, which says nothing of the person.
 */
export function objectionTokenOf(contactId: string): string {
  const person = keyedHash(`objection:${contactId}`)
  return person + proofOf(person)
}

/**
 * Tells what a token is worth before the database is asked, which costs money each time it wakes.
 * @param token The token of the address.
 * @returns `made-here` when the site made it, `old` for the form of the links sent before 2.0.1, which carry no proof, and
 * `forged` for anything else.
 */
export function objectionTokenKind(token: string): 'made-here' | 'old' | 'forged' {
  if (token.length === PERSON_LENGTH) return 'old'
  const sent = Buffer.from(token.slice(PERSON_LENGTH))
  const expected = Buffer.from(proofOf(token.slice(0, PERSON_LENGTH)))
  return sent.length === expected.length && timingSafeEqual(sent, expected) ? 'made-here' : 'forged'
}
