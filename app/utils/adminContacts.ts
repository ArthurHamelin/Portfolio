import type { ContactApplication, ContactRow, ContactSheet } from '#shared/admin/contactRows'
import { FOLLOW_UP_DAYS, followUpState } from '#shared/admin/followUps'
import { composerPath, isFollowedUpHere, letterLink, sentMailLink } from './adminApplicationSheet'
import type { TrailLine } from './adminApplicationSheet'
import { datedActionText } from './adminApplications'
import type { AdminWords } from './adminApplications'
import { addDays, dayField } from './adminFields'

// The sentences of the contacts (Spec 22; mockup V2 boards AdminContacts and AdminContact).

/** What the name of a contact must look like in “Nouveau contact”: two words at least. */
export const FULL_NAME = '\\s*\\S+\\s+\\S.*'

/**
 * Parts a name typed in one field. “Modifier” corrects the first names of two words.
 * @param name “Camille Martin”.
 * @returns The first word, and the rest.
 */
export function splitName(name: string): { firstName: string, lastName: string } {
  const [firstName = '', ...others] = name.trim().split(/\s+/)
  return { firstName, lastName: others.join(' ') }
}

/** How pressing a contact is, in the order of the list (Spec 22, “The list”). */
export const CONTACT_URGENCIES = ['now', 'current', 'closed'] as const
export type ContactUrgency = typeof CONTACT_URGENCIES[number]

/**
 * Says how pressing a contact is. The list comes sorted the same way, so its groups never mix.
 * @param row The contact.
 * @param daysAhead What counts the whole days from today.
 * @returns `now` when its application has something to do today or late, `closed` once that application is, else `current`.
 */
export function contactUrgency(row: Pick<ContactRow, 'status' | 'nextActionAt'>, daysAhead: AdminWords['daysAhead']): ContactUrgency {
  if (row.status === 'closed') return 'closed'
  return row.nextActionAt && daysAhead(row.nextActionAt) <= 0 ? 'now' : 'current'
}

/**
 * Says why the address of a contact was refused. For somebody who objected, nothing more is said (Spec 21).
 * @param error What the request threw.
 * @param t What translates.
 * @returns The sentence, or undefined for another failure.
 */
export function contactFailure(error: unknown, t: (key: string) => string): string | undefined {
  const { status } = error as { status?: number }
  if (status === 409) return t('admin.contacts.taken')
  return status === 422 ? t('admin.contacts.refused') : undefined
}

/**
 * Writes the exchanges with a contact, the newest first. What an application waits for is on the card above them.
 * @param sheet The contact.
 * @param words What translates and writes the dates.
 * @returns Its lines.
 */
export function historyLines(sheet: ContactSheet, words: AdminWords): TrailLine[] {
  const { t, full } = words
  return [
    ...sheet.mails.map(({ id, template, subject, sentAt }) =>
      ({ date: sentAt, key: id, title: t(`admin.contacts.sent.${template}`), text: `${full(sentAt)} · « ${subject} »`, link: sentMailLink(id, t) })),
    ...sheet.letters.map(({ id, state, style, jobTitle, updatedAt }) =>
      ({ date: updatedAt, key: id, title: t(`admin.contacts.letter.${state}`), text: `${full(updatedAt)} · ${jobTitle}, ${t(`admin.applications.sheet.letterStyle.${style}`)}`, link: letterLink(id, t) })),
    { date: sheet.createdAt, key: 'created', title: t('admin.contacts.sheet.created'), text: full(sheet.createdAt) },
  ].sort((first, second) => Date.parse(second.date) - Date.parse(first.date))
}

/** What comes next with a contact, ready to draw: one sentence, why, and the one link that does it. */
export interface ContactNext {
  title: string
  why: string
  /** It should have been done already. */
  isLate?: boolean
  /** Nothing is to be done: the card stands back, and its link is not the primary one. */
  isCalm?: boolean
  action: { label: string, icon: string, to: string }
}

const texts = 'admin.contacts.todo'

/**
 * Says what an application sent asks of its contact: to wait, to follow up after seven days, to end it after two follow-ups.
 * @param sheet The contact.
 * @param application Their latest application.
 * @param now The moment it is shown.
 * @param words What translates and counts the days.
 * @returns The follow-up, the end, or the day until which he waits.
 */
function sentNext(sheet: ContactSheet, application: ContactApplication, now: Date, words: AdminWords): ContactNext {
  const { t } = words
  const who = `${sheet.firstName} ${sheet.lastName}`
  const open = { label: t('admin.contacts.sheet.openApplication'), icon: 'briefcase', to: `/admin/candidatures/${application.id}` }
  const since = application.lastFollowUpAt ?? application.sentAt
  const state = followUpState(application, now)
  if (state === 'none' || !since) {
    const why = since ? t('admin.applications.todo.waiting.why', { day: words.dayMonth(addDays(dayField(since), FOLLOW_UP_DAYS)) }) : ''
    return { title: t(`${texts}.waiting`), why, isCalm: true, action: open }
  }
  const count = -words.daysAhead(since)
  const why = t(`admin.applications.todo.followUp.${application.followUps ? 'whyAgain' : 'why'}`, { count }, count)
  if (state === 'propose-closing') return { title: t('admin.dashboard.task.closing', { who }), why, isLate: true, action: open }
  // Written here when it left from here; otherwise he follows up where he applied, and notes it on the application.
  const action = isFollowedUpHere(application) ? { label: t('admin.applications.step.prepare'), icon: 'send', to: composerPath(application.id, sheet.id) } : open
  return { title: t(`admin.applications.todo.followUp.${application.followUps ? 'last' : 'title'}`, { who }), why, isLate: true, action }
}

/**
 * Says what comes next with a contact, from their latest application (Spec 22, “The sheet”).
 * @param sheet The contact.
 * @param now The moment it is shown.
 * @param words What translates and writes the dates.
 * @returns What to do, why, and where it is done.
 */
export function contactNext(sheet: ContactSheet, now: Date, words: AdminWords): ContactNext {
  const { t } = words
  // The one that waits for him, if any; else the latest, as in the list.
  const application = sheet.applications.find(candidate => followUpState(candidate, now) !== 'none') ?? sheet.applications[0]
  if (!application) return { title: t(`${texts}.none.title`), why: t(`${texts}.none.why`, { name: sheet.firstName }), isCalm: true, action: { label: t(`${texts}.none.action`), icon: 'briefcase', to: '/admin/candidatures' } }
  const { company } = application
  const open = { label: t('admin.contacts.sheet.openApplication'), icon: 'briefcase', to: `/admin/candidatures/${application.id}` }
  const write = { label: t('admin.applications.todo.send.action'), icon: 'mail', to: composerPath(application.id, sheet.id) }
  switch (application.status) {
    case 'to-prepare': return { title: t(`${texts}.write`, { name: sheet.firstName }), why: t('admin.applications.todo.letter.why', { company }), action: write }
    case 'sent': return sentNext(sheet, application, now, words)
    case 'answered': return { title: t('admin.dashboard.task.answered'), why: t('admin.applications.todo.reply.why', { who: sheet.firstName }), action: write }
    case 'interview': return { title: t('admin.applications.status.interview'), why: application.nextAction ? datedActionText(application.nextAction, application.nextActionAt, words.day, 'admin.applications.sheet.action', words) : '', isCalm: true, action: open }
    case 'offer': return { title: t('admin.dashboard.task.offer'), why: t('admin.applications.todo.offer.why', { company }), action: open }
    default: return { title: t('admin.contacts.group.closed'), why: application.outcome ? t(`admin.applications.outcome.${application.outcome}`) : '', isCalm: true, action: open }
  }
}

/**
 * Names the file of an export.
 * @param sheet The contact.
 * @returns “contact-camille-martin.json”.
 */
export function exportName(sheet: Pick<ContactSheet, 'firstName' | 'lastName'>): string {
  const name = `${sheet.firstName} ${sheet.lastName}`.normalize('NFD').replace(/[\u0300-\u036F]/g, '').toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, '')
  return `contact-${name || 'export'}.json`
}
