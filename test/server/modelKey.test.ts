import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { boardLetters } from '../../server/database/boardData'
import { auditLog } from '../../server/database/schema'
import { seedDatabase } from '../../server/database/seed'
import type { OutgoingMail } from '../../server/utils/sendMail'
import type { CvTailoring } from '../../shared/admin/cvTailoring'
import type { Dashboard } from '../../shared/admin/dashboard'
import type { OpenedLetter } from '../../shared/admin/letterRows'
import type { Browser } from './areaRequests'
import { runtimeConfig } from './runtimeConfig'
import { area, openBrowser, useAreaDatabase } from './signedIn'

// The key of the language model, checked with the provider (Spec 26). The provider is never called: `fetch` is a stand-in.

useAreaDatabase()

const LETTER = boardLetters[0]!.id!

/** The addresses the provider was asked, and the status it answers. */
const provider = vi.fn<(path: string) => number | Promise<number>>()

let browser: Browser
let keys = 0
beforeEach(async () => {
  await seedDatabase(area.test.url)
  browser = await openBrowser()
  // Another key each time: what is known of one is remembered.
  runtimeConfig.anthropic.apiKey = `a-key-${++keys}`
  provider.mockReset().mockReturnValue(401)
  vi.stubGlobal('useStorage', () => ({ getItem: async () => null }))
  vi.stubGlobal('fetch', async (address: string | URL) => {
    const status = await provider(new URL(String(address)).pathname)
    return Response.json(status === 200 ? { data: [], has_more: false, first_id: null, last_id: null } : { type: 'error', error: { type: 'made_up', message: 'No' } }, { status })
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  runtimeConfig.anthropic.apiKey = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/**
 * Reads the state of the key.
 * @returns The state.
 */
const state = async () => (await import('../../server/utils/modelKey')).readModelKeyState()

/**
 * Asks for a choice of tools.
 * @returns The answer.
 */
const choose = async () => browser.call((await import('../../server/api/admin/cvs/choice.post')).default as never, { method: 'POST', body: { offer: 'Un poste.', page: '' } })

describe('the check', () => {
  it('asks for the list of models, once every five minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    provider.mockReturnValue(200)
    expect([await state(), await state()]).toEqual(['ready', 'ready'])
    expect(provider.mock.calls).toEqual([['/v1/models']])
    provider.mockReturnValue(401)
    vi.advanceTimersByTime(5 * 60_000 + 1)
    expect(await state()).toBe('refused')
    // Enabled again in the console of the provider.
    provider.mockReturnValue(200)
    vi.advanceTimersByTime(5 * 60_000 + 1)
    expect(await state()).toBe('ready')
  })

  it.each([401, 403])('takes %s as a refusal', async (status) => {
    provider.mockReturnValue(status)
    expect(await state()).toBe('refused')
  })

  it.each([
    ['a limit', () => 429], ['a failure', () => 500], ['no answer', () => Promise.reject(new TypeError('fetch failed'))],
  ])('says nothing of the key after %s, and keeps what was known', async (_name, answer) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    provider.mockImplementation(answer)
    expect(await state()).toBe('ready')
    vi.advanceTimersByTime(5 * 60_000 + 1)
    provider.mockImplementation(() => 401)
    expect(await state()).toBe('refused')
    vi.advanceTimersByTime(5 * 60_000 + 1)
    provider.mockImplementation(answer)
    expect(await state()).toBe('refused')
  })

  it('is not made without a key, nor when it is switched off', async () => {
    runtimeConfig.anthropic.isKeyChecked = false
    expect(await state()).toBe('ready')
    runtimeConfig.anthropic.isKeyChecked = true
    runtimeConfig.anthropic.apiKey = ''
    expect(await state()).toBe('absent')
    expect(provider).not.toHaveBeenCalled()
  })
})

describe('a refused key', () => {
  it('takes the model off every screen, which say why', async () => {
    const { body: letter } = await browser.call((await import('../../server/api/admin/letters/[id].get')).default as never, { method: 'GET', params: { id: LETTER } })
    expect(letter as OpenedLetter).toMatchObject({ modelKey: 'refused', drafting: null })
    const { body: tailoring } = await browser.call((await import('../../server/api/admin/cvs/content.get')).default as never, { method: 'GET' })
    expect(tailoring as CvTailoring).toMatchObject({ modelKey: 'refused', today: null })
    const { body: dashboard } = await browser.call((await import('../../server/api/admin/dashboard.get')).default as never, { method: 'GET' })
    expect(dashboard as Dashboard).toMatchObject({ isModelKeyRefused: true })
  })

  it('spends no request of the day, and nothing reaches the model', async () => {
    expect(await choose()).toMatchObject({ status: 502, data: { refusal: 'key' } })
    const { body } = await browser.call((await import('../../server/api/admin/letters/[id].get')).default as never, { method: 'GET', params: { id: LETTER } })
    const readAt = new Date((body as OpenedLetter).updatedAt).toISOString()
    expect(await browser.call((await import('../../server/api/admin/letters/[id]/draft.post')).default as never, { method: 'POST', params: { id: LETTER }, body: { offer: 'Un poste.', readAt } })).toMatchObject({ status: 502, data: { refusal: 'key' } })
    expect(provider.mock.calls).toEqual([['/v1/models']])
    expect(await area.test.database.$count(auditLog, eq(auditLog.action, 'cv.tailored'))).toBe(0)
    expect(await area.test.database.$count(auditLog, eq(auditLog.action, 'letter.drafted'))).toBe(0)
  })

  it('is noticed as soon as the model is asked, though the last check was good', async () => {
    provider.mockImplementation(path => path === '/v1/models' ? 200 : 401)
    expect(await choose()).toMatchObject({ status: 502, data: { refusal: 'key' } })
    expect(await state()).toBe('refused')
    expect(provider.mock.calls).toEqual([['/v1/models'], ['/v1/messages']])
  })
})

describe('the alert of the night', () => {
  beforeEach(async () => {
    runtimeConfig.mail.folder = await mkdtemp(join(tmpdir(), 'alerts-'))
  })
  afterEach(async () => {
    await rm(runtimeConfig.mail.folder, { recursive: true, force: true })
    runtimeConfig.mail.folder = ''
  })

  /**
   * Runs what the timer runs about the key.
   * @returns When it is over.
   */
  const alert = async () => (await import('../../server/utils/alerts')).alertRefusedModelKey()

  /**
   * Reads the e-mails that left.
   * @returns The e-mails.
   */
  const sent = async () => Promise.all((await readdir(runtimeConfig.mail.folder)).map(async name => JSON.parse(await readFile(join(runtimeConfig.mail.folder, name), 'utf8')) as OutgoingMail))

  it('leaves once per key, without anything of the key', async () => {
    await alert()
    await alert()
    const mails = await sent()
    expect(mails.map(({ subject }) => subject)).toEqual(['La clé de l’IA est refusée'])
    const entries = await area.test.database.select().from(auditLog).where(eq(auditLog.action, 'model-key.checked'))
    expect(entries).toMatchObject([{ target: expect.stringMatching(/^empreinte [0-9a-f]{8}$/), result: 'refused' }])
    expect(JSON.stringify([mails, entries, vi.mocked(console.error).mock.calls])).not.toContain(runtimeConfig.anthropic.apiKey)
    runtimeConfig.anthropic.apiKey += '-next'
    await alert()
    expect(await sent()).toHaveLength(2)
  })

  it('does not leave for a good key', async () => {
    provider.mockReturnValue(200)
    await alert()
    expect(await sent()).toEqual([])
  })

  it('never makes the purge fail', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { useDatabase } = await import('../../server/utils/database')
    vi.spyOn(useDatabase(), '$count').mockImplementation(() => {
      throw new Error('down')
    })
    await expect(alert()).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
  })
})
