import { and, eq, sql } from 'drizzle-orm'
import { applicationContacts, applications, auditLog, contacts, letters } from '../database/schema'
import type { AuditAction } from '../../shared/admin/vocabulary'
import { useDatabase } from '../utils/database'
import type { Transaction } from './applicationPeople'
import { insertAuditEntry } from './audit'
import { holdSignIns } from './signIns'

// The requests to the language model (Specs 23 and 26): what a first draft is made of, and how many left today.

/** What the model is asked for, as the audit log names it. */
export type ModelAction = Extract<AuditAction, 'letter.drafted' | 'cv.tailored'>

/**
 * Finds the requests of today, in Paris. The audit log counts them: nobody can take an entry out of it.
 * @param action What was asked.
 * @returns The condition.
 */
const askedToday = (action: ModelAction) => and(
  eq(auditLog.action, action), eq(auditLog.result, 'ok'),
  sql`${auditLog.createdAt} >= date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'`,
)

/**
 * Counts what the model was asked for today.
 * @param action What was asked.
 * @param database The transaction that reads them, if any.
 * @returns Their number.
 */
export const countDrafts = (action: ModelAction, database: Transaction | ReturnType<typeof useDatabase> = useDatabase()): Promise<number> => database.$count(auditLog, askedToday(action))

/**
 * Takes one of the requests of the day, before the model is asked. One at a time holds the ways to sign in, as for the e-mails
 * (`reserveSending`), so that two requests at once cannot both take the last one.
 * @param entry What the audit log keeps of it, never its content.
 * @param cap The most in a day.
 * @returns False when none is left.
 */
export async function reserveDraft(entry: typeof auditLog.$inferInsert & { action: ModelAction }, cap: number): Promise<boolean> {
  return useDatabase().transaction(async (transaction) => {
    await holdSignIns(transaction)
    if (await countDrafts(entry.action, transaction) >= cap) return false
    await insertAuditEntry(entry, transaction)
    return true
  })
}

/**
 * Reads what a draft is asked for, and the people whose names must not leave.
 * @param id The letter.
 * @returns The letter's language and last change, its application, and the contact book; undefined without such a letter.
 */
export async function readDraftSource(id: string) {
  const database = useDatabase()
  const [found] = await database.select({
    language: letters.language, updatedAt: letters.updatedAt, applicationId: applications.id, company: applications.company, jobTitle: applications.jobTitle,
  }).from(letters).innerJoin(applications, eq(applications.id, letters.applicationId)).where(eq(letters.id, id))
  if (!found) return undefined
  const people = await database.select({ firstName: contacts.firstName, lastName: contacts.lastName, isConcerned: sql<boolean>`${applicationContacts.contactId} is not null` })
    .from(contacts).leftJoin(applicationContacts, and(eq(applicationContacts.contactId, contacts.id), eq(applicationContacts.applicationId, found.applicationId)))
  return { ...found, people }
}

/**
 * Notes that he read the draft of the model, or not yet.
 * @param id The letter.
 * @param reviewed Whether he did.
 * @param readAt The last change he had seen: a newer draft is not the one he read.
 * @returns False when the letter has changed since, was not drafted by the model, or does not exist.
 */
export async function markReviewed(id: string, reviewed: boolean, readAt: Date): Promise<boolean> {
  // Not a change of the text: an editor left open goes on.
  return (await useDatabase().update(letters).set({ reviewed, updatedAt: sql`${letters.updatedAt}` })
    .where(and(eq(letters.id, id), eq(letters.draftedByModel, true), sql`date_trunc('milliseconds', ${letters.updatedAt}) = ${readAt.toISOString()}::timestamptz`))
    .returning({ id: letters.id })).length > 0
}

/**
 * Reads the whole contact book, whose names must not leave with an offer.
 * @returns The people. Without an application, only their whole names are looked for.
 */
export const readPeople = async () => (await useDatabase().select({ firstName: contacts.firstName, lastName: contacts.lastName }).from(contacts))
  .map(person => ({ ...person, isConcerned: false }))
