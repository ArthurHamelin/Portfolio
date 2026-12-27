import { passkeys, passwordSignIns } from '../database/schema'
import type { Transaction } from './applicationPeople'

/**
 * Holds every way to sign in until the end of a transaction, so that what is counted in a day is counted by one request at
 * a time. A session needs a passkey or the password: with one of the two tables empty, the other still has a row to hold.
 * @param transaction The transaction.
 */
export async function holdSignIns(transaction: Transaction): Promise<void> {
  await transaction.select({ id: passkeys.id }).from(passkeys).orderBy(passkeys.id).for('no key update')
  await transaction.select({ id: passwordSignIns.id }).from(passwordSignIns).for('no key update')
}
