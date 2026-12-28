import { boardApplicationContacts, boardApplications, boardContacts, boardLetters, boardMails, contactId } from '../../../server/database/boardData'
import type { ContactList, ContactSheet } from '../../../shared/admin/contactRows'
import { answerWith, NOTE, panel, SESSION, shellPairs, tabPairs, TODAY } from '../admin'
import type { Entry, Pair } from '../manifest'

// The contacts (Spec 22, issue 241), with the rows of the seed.

/**
 * Finds the application of a contact of the seed.
 * @param id The contact.
 * @returns The application.
 */
const applicationOf = (id?: string) => boardApplications.find(application => application.id === boardApplicationContacts.find(({ contactId }) => contactId === id)?.applicationId)!

/** The first page as the board draws it: seven contacts of the seed, the most pressing first, as the server sorts them. */
const LIST = {
  next: 'next',
  waiting: 3,
  counts: { 'to-prepare': 4, 'sent': 8, 'answered': 1, 'interview': 1, 'offer': 0, 'closed': 3, 'none': 0 },
  rows: [1, 2, 3, 5, 4, 6, 7].map((number) => {
    const contact = boardContacts[number - 1]!
    const { jobTitle, status, outcome, nextAction, nextActionAt } = applicationOf(contact.id)
    const mail = boardMails.filter(({ contactId }) => contactId === contact.id).at(-1)
    return { ...contact, jobTitle, status, outcome, nextAction, nextActionAt, lastMail: mail?.template ?? null, lastMailAt: mail?.sentAt ?? null }
  }),
} as unknown as ContactList

const SHEET = {
  ...boardContacts[0],
  deletedOn: '2029-12-08T09:00:00+01:00',
  applications: [{ ...applicationOf(contactId(1)), followUps: 0, lastFollowUpAt: null }],
  mails: [boardMails[0]],
  letters: [{ ...boardLetters[0], jobTitle: 'Chef de projet IT' }],
} as unknown as ContactSheet

const PATH = `contacts/${contactId(1)}`

const sheetPairs: Pair[] = [
  { name: 'title', board: 'h1', site: page => page.getByRole('heading', { level: 1 }) },
  { name: 'way back', board: '.lead2 a', site: page => page.getByRole('main').getByRole('link', { name: 'Contacts', exact: true }) },
  { name: 'position', board: '.lead2 b', site: page => page.getByText('Responsable recrutement, Entreprise A') },
  { name: 'write', board: '.ub:text("Écrire")', site: page => page.getByRole('main').getByRole('link', { name: /^Écrire/ }) },
  { name: 'more', board: '.ub.dots', site: page => page.getByRole('button', { name: 'Autres actions' }) },
  { name: 'next step', board: '.first', site: page => page.getByRole('region', { name: 'À faire avec cette personne' }) },
  { name: 'next step title', board: '.first h2', site: page => page.getByRole('heading', { name: 'Relancer Camille Martin' }) },
  { name: 'next step why', board: '.first .late', site: page => page.getByText('Envoyée il y a 13 jours, toujours sans réponse.') },
  { name: 'next step button', board: '.first .ub.pri', site: page => page.getByRole('link', { name: 'Préparer la relance' }) },
  { name: 'exchanges', board: '.pn >> nth=0', site: panel('Vos échanges') },
  { name: 'panel title', board: '.pn h2', site: page => page.getByRole('heading', { name: 'Vos échanges' }) },
  { name: 'letter link', board: '.tl li >> nth=0 >> a', site: page => page.getByRole('listitem').getByRole('link', { name: 'Ouvrir la lettre' }) },
  { name: 'sent mail', board: '.tl li >> nth=1 >> a', site: page => page.getByRole('link', { name: /^Revoir l’e-mail/ }) },
  { name: 'mail', board: '.tl li >> nth=1 >> small', site: page => page.getByText(/disponible en avril 2027/) },
  { name: 'created', board: '.tl li >> nth=2 >> b', site: page => page.getByText('Contact créé') },
  { name: 'deletion day', board: '.pn > p.mu', site: page => page.getByText(/^Sans nouvel échange/) },
  { name: 'person', board: '.pn >> nth=1', site: panel('La personne') },
  { name: 'label', board: '.dl dt', site: page => page.getByRole('term') },
  { name: 'value', board: '.dl dd >> nth=1', site: page => page.getByRole('definition').nth(1) },
  { name: 'application', board: '.dl a', site: page => page.getByRole('link', { name: 'Chef de projet IT' }) },
  { name: 'status', board: '.dl .chip', site: page => page.getByRole('definition').getByText('Envoyée', { exact: true }) },
  { name: 'source', board: '.src summary', site: page => page.getByText('D’où vient son adresse'),
    // The viewer of the boards draws a summary as wide as its words; the site gives it the line.
    ignored: ['width'] },
  { name: 'notes', board: '#notes', site: page => page.getByRole('textbox', { name: 'Notes' }) },
]

/** The screens of the contacts. */
export const contactEntries: Entry[] = [
  {
    board: 'AdminContacts', url: '/admin/contacts', theme: 'light', date: TODAY, prepare: answerWith({ ...SESSION, contacts: LIST }), masks: [NOTE], maxDifference: 0.01,
    pairs: [
      ...shellPairs,
      { name: 'new contact', board: '.ub.pri', site: page => page.getByRole('button', { name: 'Nouveau contact' }) },
      { name: 'lead', board: '.lead2', site: page => page.getByText(/^Les personnes de tes candidatures/) },
      { name: 'waiting', board: '.lead2 b', site: page => page.getByText('3 attendent un signe de toi.') },
      { name: 'search', board: '#search', site: page => page.getByRole('searchbox') },
      { name: 'list', board: '.tb', site: page => page.getByRole('table') },
      { name: 'column title', board: '.tb thead th', site: page => page.getByRole('columnheader') },
      { name: 'group', board: '.tb .gh th', site: page => page.getByRole('rowheader').first() },
      { name: 'last group', board: '.tb .gh th >> nth=2', site: page => page.getByRole('rowheader').nth(2) },
      { name: 'contact', board: '.tb td b', site: page => page.getByText('Camille Martin', { exact: true }) },
      { name: 'role', board: '.tb td small', site: page => page.getByText('Responsable recrutement, Entreprise A') },
      { name: 'late action', board: '.tb .late', site: page => page.getByText('Relancer', { exact: true }).first() },
      { name: 'its day', board: '.tb td >> nth=1 >> small', site: page => page.getByText('depuis le 15/12') },
      { name: 'application', board: '.tb td >> nth=2', site: page => page.getByRole('cell', { name: /^Chef de projet IT/ }) },
      { name: 'status', board: '.tb .chip.b', site: page => page.getByRole('cell', { name: /^Chef de projet IT/ }).locator('.chip') },
      { name: 'last exchange', board: '.tb td >> nth=3', site: page => page.getByRole('cell', { name: /^08\/12/ }) },
      { name: 'last row', board: '.tb tbody:last-child tr:last-child td', site: page => page.getByRole('row').last().getByRole('cell') },
      { name: 'open', board: '.tb .ub', site: page => page.getByRole('link', { name: 'Ouvrir la fiche de Camille Martin' }),
        // As on the applications: the column follows the texts, hence the font of the machine.
        ignored: ['x'] },
      { name: 'shown', board: 'text=7 contacts affichés', site: page => page.getByText('7 contacts affichés') },
      { name: 'next page', board: 'text=Suivants', site: page => page.getByRole('button', { name: 'Suivants' }) },
    ],
  },
  { board: 'AdminContact', url: `/admin/${PATH}`, theme: 'light', date: TODAY, prepare: answerWith({ ...SESSION, [PATH]: SHEET }), masks: [NOTE], pairs: [...shellPairs, ...sheetPairs], maxDifference: 0.01 },
  { board: 'AdminContactMobile', url: `/admin/${PATH}`, theme: 'light', date: TODAY, prepare: answerWith({ ...SESSION, [PATH]: SHEET }), masks: [NOTE], pairs: [...tabPairs, ...sheetPairs], maxDifference: 0.01 },
]
