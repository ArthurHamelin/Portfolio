import { and, eq, isNotNull } from 'drizzle-orm'
import { contacts, mails } from '../database/schema'
import { useDatabase } from '../utils/database'
import { deleteContacts } from './contacts'
import { insertSuppression } from './suppressions'

/**
 * Deletes the contact a token belongs to and remembers never to write to their address again, nor to those the e-mails
 * left to before it changed: all of it, or nothing.
 * @param tokenHash The hash of the token.
 * @param hashEmail Writes an address as the list of objections keeps it.
 * @returns False when the token belongs to nobody, or not any more.
 */
export async function recordObjection(tokenHash: string, hashEmail: (email: string) => string): Promise<boolean> {
  return useDatabase().transaction(async (transaction) => {
    const [person] = await transaction.select({ id: contacts.id, email: contacts.email }).from(contacts).where(eq(contacts.objectionTokenHash, tokenHash)).for('update')
    if (!person) return false
    const written = await transaction.selectDistinct({ hash: mails.recipientHash }).from(mails).where(and(eq(mails.contactId, person.id), isNotNull(mails.recipientHash)))
    for (const hash of new Set([hashEmail(person.email), ...written.map(mail => mail.hash!)])) await insertSuppression(hash, transaction)
    await deleteContacts(transaction, eq(contacts.objectionTokenHash, tokenHash))
    return true
  })
}
