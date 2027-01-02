import type { RequestEvent } from 'nuxt/server'
import type { AuditAction, AuditResult } from '../../shared/admin/vocabulary'
import { insertAuditEntry } from '../repositories/audit'
import { countRefusals } from '../repositories/passwordSignIn'
import { browserLabel, hashedAddress } from './clientAddress'

/** One hour, in milliseconds. */
const HOUR = 3_600_000

/** How many refusals an hour, from anywhere, before the next ones are no longer written: it bounds what guessing costs. */
const REFUSALS_PER_HOUR = 100

/**
 * The same for a browser that signed in before. Strangers are no longer written from a hundred on, so they cannot reach
 * it: it only bounds what a copied cookie costs.
 */
const REFUSALS_PER_HOUR_KNOWN = 1000

/**
 * Tells whether the refusals of the last hour are so many that the log must not grow with the next ones: nothing can be
 * taken out of it for twelve months.
 * @param actions The actions refused, counted together.
 * @param isKnown Whether the browser carries the cookie of a former sign-in.
 * @returns True from a hundred on, whoever caused them; from a thousand on for a known browser.
 */
export const hasTooManyRefusals = async (actions: AuditAction[], isKnown = false): Promise<boolean> =>
  await countRefusals(actions, new Date(Date.now() - HOUR)) >= (isKnown ? REFUSALS_PER_HOUR_KNOWN : REFUSALS_PER_HOUR)

/**
 * Makes an entry of the audit log (Spec 21).
 * @param event The request behind the action.
 * @param action What was done, or tried.
 * @param target What it was done to: never a secret, a session id or a full e-mail address.
 * @param result Whether it was done or refused.
 * @returns The entry.
 */
export const auditEntry = <Action extends AuditAction>(event: RequestEvent, action: Action, target?: string, result: AuditResult = 'ok') => ({ action, target, result, ipHash: hashedAddress(event), browser: browserLabel(event) })

/**
 * Adds one entry to the audit log (Spec 21).
 * @param event The request behind the action.
 * @param action What was done, or tried.
 * @param target What it was done to: never a secret, a session id or a full e-mail address.
 * @param result Whether it was done or refused.
 */
export async function writeAudit(event: RequestEvent, action: AuditAction, target?: string, result: AuditResult = 'ok'): Promise<void> {
  await insertAuditEntry(auditEntry(event, action, target, result))
}
