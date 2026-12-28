import { describe, expect, it } from 'vitest'
import type { ContactSheet } from '../../shared/admin/contactRows'
import { contactFailure, contactNext, contactUrgency, exportName, FULL_NAME, historyLines, splitName } from '../../app/utils/adminContacts'
import { translate, wordsOn } from './adminWords'

const words = wordsOn('2026-12-21')

const SHEET = {
  firstName: 'Camille', lastName: 'Martin', createdAt: '2026-12-08T09:03:00+01:00',
  applications: [{ id: 'a', status: 'sent', sentAt: '2026-12-08T09:12:00+01:00', followUps: 0, lastFollowUpAt: null }],
  mails: [{ id: 'm', template: 'first-contact', subject: 'Chef de projet IT', sentAt: '2026-12-08T09:12:00+01:00' }],
  letters: [{ id: 'l', state: 'draft', style: 'site', jobTitle: 'Chef de projet IT', updatedAt: '2026-12-21T09:20:00+01:00' }],
} as unknown as ContactSheet

describe('the name typed in one field', () => {
  it.each([['Camille Martin', 'Camille', 'Martin'], ['  Anne  Le Goff ', 'Anne', 'Le Goff'], ['Jean-Pierre Roux', 'Jean-Pierre', 'Roux']])('parts “%s”', (name, firstName, lastName) => {
    expect(name).toMatch(new RegExp(`^(?:${FULL_NAME})$`, 'v'))
    expect(splitName(name)).toEqual({ firstName, lastName })
  })

  it('needs two words', () => {
    expect('Camille ').not.toMatch(new RegExp(`^(?:${FULL_NAME})$`, 'v'))
  })
})

it('says how pressing a contact is', () => {
  expect(contactUrgency({ status: 'sent', nextActionAt: '2026-12-21T09:00:00+01:00' }, words.daysAhead)).toBe('now')
  expect(contactUrgency({ status: 'sent', nextActionAt: '2026-12-15T09:00:00+01:00' }, words.daysAhead)).toBe('now')
  expect(contactUrgency({ status: 'interview', nextActionAt: '2027-01-06T10:00:00+01:00' }, words.daysAhead)).toBe('current')
  expect(contactUrgency({ status: null, nextActionAt: null }, words.daysAhead)).toBe('current')
  expect(contactUrgency({ status: 'closed', nextActionAt: '2026-12-15T09:00:00+01:00' }, words.daysAhead)).toBe('closed')
})

it('says why an address is refused, and nothing more for somebody who objected', () => {
  expect(contactFailure({ status: 409 }, translate)).toBe('Cette adresse est déjà dans tes contacts.')
  expect(contactFailure({ status: 422 }, translate)).toBe('Cette adresse ne peut pas être ajoutée.')
  expect(contactFailure({ status: 500 }, translate)).toBeUndefined()
})

it('writes the exchanges, the newest first', () => {
  expect(historyLines(SHEET, words).map(({ title, text }) => [title, text])).toEqual([
    ['Lettre de motivation en brouillon', '21/12/2026 à 09:20 · Chef de projet IT, style du site'],
    ['Premier contact envoyé', '08/12/2026 à 09:12 · « Chef de projet IT »'],
    ['Contact créé', '08/12/2026 à 09:03'],
  ])
})

describe('what comes next with a contact', () => {
  const now = new Date('2026-12-21T09:30:00+01:00')
  const [application] = SHEET.applications

  /**
   * Says what comes next when the latest application is as given.
   * @param changes What differs from an application sent on the site thirteen days ago.
   * @returns The card.
   */
  const nextWith = (changes: object) => contactNext({ ...SHEET, id: 'c', applications: [{ ...application!, company: 'Entreprise A', sentVia: 'site-mail', ...changes }] } as ContactSheet, now, words)

  it('proposes the follow-up where it is written', () => {
    expect(nextWith({})).toEqual({
      title: 'Relancer Camille Martin', why: 'Envoyée il y a 13 jours, toujours sans réponse.', isLate: true,
      action: { label: 'Préparer la relance', icon: 'send', to: '/admin/candidatures/a/ecrire?contact=c' },
    })
    expect(nextWith({ sentVia: 'linkedin' }).action).toEqual({ label: 'Ouvrir la candidature', icon: 'briefcase', to: '/admin/candidatures/a' })
    expect(nextWith({ followUps: 2, lastFollowUpAt: '2026-12-10T09:00:00+01:00' })).toMatchObject({ title: 'Toujours sans nouvelles de Camille Martin', isLate: true })
  })

  it('stands back while nothing is to be done', () => {
    expect(nextWith({ sentAt: '2026-12-18T09:00:00+01:00' })).toMatchObject({ title: 'En attente de sa réponse', why: 'Tu pourras relancer le 25/12.', isCalm: true })
    expect(nextWith({ status: 'closed', outcome: 'refused' })).toMatchObject({ title: 'Candidature terminée', why: 'Refusée', isCalm: true })
    expect(contactNext({ ...SHEET, applications: [] }, now, words)).toMatchObject({ title: 'Pas encore de candidature', isCalm: true, action: { to: '/admin/candidatures' } })
  })

  it.each<[string, object, object]>([
    ['a last follow-up', { followUps: 1, lastFollowUpAt: '2026-12-13T09:00:00+01:00' }, { title: 'Relancer une dernière fois', isLate: true }],
    ['the day an application left, not known', { sentAt: null }, { title: 'En attente de sa réponse', why: '' }],
    ['an interview with something to prepare', { status: 'interview', nextAction: 'Préparer', nextActionAt: '2027-01-05T00:00:00+01:00' }, { title: 'Entretien', why: expect.stringContaining('réparer'), isCalm: true }],
    ['an interview with nothing noted', { status: 'interview', nextAction: null }, { title: 'Entretien', why: '' }],
    ['an offer', { status: 'offer' }, { title: 'Donner ta réponse', why: expect.stringContaining('Entreprise A') }],
    ['an application closed without a reason', { status: 'closed', outcome: null }, { title: 'Candidature terminée', why: '' }],
  ])('says what goes with %s', (_name, changes, card) => {
    expect(nextWith(changes)).toMatchObject(card)
  })

  it('leads to the e-mail before anything left and after an answer', () => {
    expect(nextWith({ status: 'to-prepare', sentAt: null })).toMatchObject({ title: 'Écrire à Camille', why: 'Tu n’as encore rien envoyé à Entreprise A.', action: { label: 'Écrire l’e-mail' } })
    expect(nextWith({ status: 'answered' })).toMatchObject({ title: 'Répondre', why: 'Camille t’a répondu. À toi de jouer.' })
  })

  it('shows the application that waits before the latest', () => {
    const applications = [{ ...application!, id: 'b', status: 'closed' as const }, { ...application!, followUps: 2, lastFollowUpAt: '2026-12-10T09:00:00+01:00' }]
    expect(contactNext({ ...SHEET, applications } as ContactSheet, now, words).action.to).toBe('/admin/candidatures/a')
  })
})

it('names the file of an export after the person', () => {
  expect(exportName({ firstName: 'Yaël', lastName: 'Le Fort' })).toBe('contact-yael-le-fort.json')
  expect(exportName({ firstName: '李', lastName: '小龍' })).toBe('contact-export.json')
})
