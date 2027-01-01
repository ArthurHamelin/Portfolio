import { beforeEach, describe, expect, it } from 'vitest'
import { applicationId, contactId } from '../../server/database/boardData'
import { seedDatabase } from '../../server/database/seed'
import type { Browser } from './areaRequests'
import './mailRenderer'
import { area, openBrowser, useAreaDatabase } from './signedIn'

// What each route answers about a row that is not there, or that another one stands in the way of (Spec 21).

useAreaDatabase()

const NOBODY = '00000000-0000-4000-8000-00000000dead'

let browser: Browser
beforeEach(async () => {
  await seedDatabase(area.test.url)
  browser = await openBrowser()
})

describe('a row that is not there', () => {
  it.each<[string, () => Promise<{ default: unknown }>, string, unknown?]>([
    ['the status of an application', () => import('../../server/api/admin/applications/[id]/status.post'), 'POST', { status: 'sent' }],
    ['a change of a contact', () => import('../../server/api/admin/contacts/[id].patch'), 'PATCH', { role: 'RH' }],
    ['the export of a contact', () => import('../../server/api/admin/contacts/[id]/export.get'), 'GET'],
    ['an e-mail', () => import('../../server/api/admin/mails/[id].get'), 'GET'],
    ['the sending of an e-mail', () => import('../../server/api/admin/mails/[id]/send.post'), 'POST', { seen: 'a'.repeat(64), nextAction: null, nextActionAt: null }],
    ['the test of an e-mail', () => import('../../server/api/admin/mails/[id]/test.post'), 'POST'],
    ['what became of an e-mail', () => import('../../server/api/admin/mails/[id]/settle.post'), 'POST', { hasLeft: true, nextAction: null, nextActionAt: null }],
    ['a passkey', () => import('../../server/api/admin/passkeys/[id].delete'), 'DELETE'],
  ])('answers 404 for %s', async (_name, load, method, body) => {
    expect((await browser.call((await load()).default as never, { method, params: { id: NOBODY }, body })).status).toBe(404)
  })
})

describe('the address of a contact', () => {
  it('cannot become that of another one', async () => {
    const { default: patch } = await import('../../server/api/admin/contacts/[id].patch')
    const { default: read } = await import('../../server/api/admin/contacts/[id].get')
    const { email } = (await browser.call(read, { method: 'GET', params: { id: contactId(2) } })).body
    expect((await browser.call(patch, { method: 'PATCH', params: { id: contactId(1) }, body: { email } })).status).toBe(409)
  })
})

it('says that no password is saved', async () => {
  const { default: read } = await import('../../server/api/admin/password/index.get')
  expect((await browser.call(read, { method: 'GET' })).body).toMatchObject({ saved: null })
})

it('tells a text that is only spaces from a text', async () => {
  const { default: patch } = await import('../../server/api/admin/applications/[id].patch')
  const { default: read } = await import('../../server/api/admin/applications/[id].get')
  expect((await browser.call(patch, { method: 'PATCH', params: { id: applicationId(1) }, body: { nextAction: '  ', nextActionAt: null } })).status).toBe(200)
  expect((await browser.call(read, { method: 'GET', params: { id: applicationId(1) } })).body).toMatchObject({ nextAction: null })
})
