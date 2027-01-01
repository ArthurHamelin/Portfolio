import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { getCACertificates, setDefaultCACertificates } from 'node:tls'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import route from '../../server/api/monitoring.get'
import { useDatabase } from '../../server/utils/database'
import type { HealthReport, Service } from '../../shared/monitoring'
import { Browser } from './areaRequests'
import type { CallResult } from './areaRequests'
import { startMailServer } from './mailServer'
import type { MailServer } from './mailServer'
import { runtimeConfig } from './runtimeConfig'
import { useAreaDatabase } from './signedIn'

// The state of the services (Spec 21, “Monitoring”). The model is not asked: its own check has its tests.

useAreaDatabase()

const probeModelKey = vi.hoisted(() => vi.fn<() => Promise<'accepted' | 'refused' | 'unreachable'>>())
vi.mock('../../server/utils/modelKey', () => ({ probeModelKey }))

/** The time given to the services, which lasts until a test ends it. */
const patience = vi.hoisted(() => vi.fn<() => Promise<void>>())
vi.mock('node:timers/promises', () => ({ setTimeout: patience }))

/** The clock of the site: a minute passes between two tests, so that none is given the report of another. */
let clock = Date.now()

const SECRET = randomUUID() + randomUUID()
const authorities = getCACertificates('default')

/** The status the made-up counter of the visits answers. */
let counterStatus = 200
const counter = createServer((_request, response) => response.writeHead(counterStatus).end())
let mailServer: MailServer

beforeAll(async () => {
  mailServer = await startMailServer()
  setDefaultCACertificates([...authorities, mailServer.certificate])
  await new Promise<void>(resolve => counter.listen(0, 'localhost', resolve))
})

afterAll(() => {
  mailServer.stop()
  counter.close()
  setDefaultCACertificates(authorities)
  vi.restoreAllMocks()
})

beforeEach(() => {
  clock += 60_000
  vi.spyOn(Date, 'now').mockImplementation(() => clock)
  patience.mockReset().mockReturnValue(new Promise(() => {}))
  counterStatus = 200
  mailServer.answers = {}
  mailServer.lines.length = 0
  probeModelKey.mockReset().mockResolvedValue('accepted')
  runtimeConfig.anthropic.apiKey = randomUUID()
  runtimeConfig.monitoringSecret = SECRET
  runtimeConfig.umamiHost = `http://localhost:${(counter.address() as AddressInfo).port}`
  runtimeConfig.mail = { from: 'bonjour@site.example', folder: '', host: 'localhost', port: mailServer.port, password: randomUUID() }
})

/**
 * Asks for the state of the services, as a monitoring tool does.
 * @param authorization The header sent, if any.
 * @param query The query of the address.
 * @returns The answer.
 */
const ask = (authorization = `Bearer ${SECRET}`, query: Record<string, string> = { database: 'true' }): Promise<CallResult> =>
  new Browser().call(route, { method: 'GET', query, headers: { 'origin': '', 'sec-fetch-site': '', ...(authorization && { authorization }) } })

/**
 * Finds a service in a report.
 * @param answer The answer of the route.
 * @param name The service.
 * @returns Its state.
 */
const find = (answer: CallResult, name: Service) => (answer.body as unknown as HealthReport).services.find(({ service }) => service === name)

describe('the report', () => {
  it('says that all is well, without sending an e-mail', async () => {
    const answer = await ask()
    expect(answer.body).toMatchObject({ isHealthy: true, services: [{ service: 'database', state: 'ok' }, { service: 'mail', state: 'ok' }, { service: 'model', state: 'ok' }, { service: 'analytics', state: 'ok' }] })
    expect(mailServer.lines.some(line => line.startsWith('AUTH'))).toBe(true)
    expect(mailServer.lines.filter(line => /^(?:MAIL|RCPT|DATA)/.test(line))).toEqual([])
  })

  it('names what failed by its code alone, and still checks the others', async () => {
    mailServer.answers = { AUTH: '535 bonjour@site.example is unknown' }
    probeModelKey.mockResolvedValue('refused')
    counterStatus = 502
    const answer = await ask()
    expect(answer.body.isHealthy).toBe(false)
    expect(find(answer, 'database')).toMatchObject({ state: 'ok', reason: null })
    expect(find(answer, 'mail')).toMatchObject({ state: 'failed', reason: 'EAUTH 535' })
    expect(find(answer, 'model')).toMatchObject({ state: 'failed', reason: 'REFUSED' })
    expect(find(answer, 'analytics')).toMatchObject({ state: 'failed', reason: '502' })
    expect(JSON.stringify(answer.body)).not.toMatch(/bonjour@/)
  })

  it('says that the database is down, without its address', async () => {
    const cause = Object.assign(new Error('connect postgres://someone:hidden@database'), { code: 'ECONNREFUSED' })
    vi.spyOn(useDatabase(), 'execute').mockRejectedValueOnce(new Error('Failed query', { cause }))
    const answer = await ask()
    expect(find(answer, 'database')).toMatchObject({ state: 'failed', reason: 'ECONNREFUSED' })
    expect(JSON.stringify(answer.body)).not.toMatch(/someone|hidden|query/)
  })

  it('does not count as down what was never set', async () => {
    runtimeConfig.mail.password = ''
    runtimeConfig.umamiHost = ''
    runtimeConfig.anthropic.apiKey = ''
    const answer = await ask()
    expect(answer.body.isHealthy).toBe(true)
    for (const service of ['mail', 'model', 'analytics'] as const) expect(find(answer, service)).toEqual({ service, state: 'off', milliseconds: null, reason: null })
  })

  it('lets the database sleep unless it is asked for', async () => {
    const execute = vi.spyOn(useDatabase(), 'execute')
    const answer = await ask(undefined, {})
    expect(execute).not.toHaveBeenCalled()
    expect(answer.body.isHealthy).toBe(true)
    expect(find(answer, 'database')).toBeUndefined()
    expect(find(answer, 'mail')).toMatchObject({ state: 'ok' })
  })

  it('gives up on a service that does not answer', async () => {
    probeModelKey.mockReturnValue(new Promise(() => {}))
    patience.mockImplementation(() => new Promise(resolve => setTimeout(resolve, 500)))
    const answer = await ask()
    expect(find(answer, 'model')).toMatchObject({ state: 'failed', reason: 'TIMEOUT' })
    expect(find(answer, 'database')).toMatchObject({ state: 'ok' })
  })

  it('is given again for ten seconds, then made anew', async () => {
    const first = await ask()
    expect((await ask()).body).toBe(first.body)
    clock += 11_000
    expect((await ask()).body).not.toBe(first.body)
    expect(probeModelKey).toHaveBeenCalledTimes(2)
  })
})

describe('the secret', () => {
  it('is asked for', async () => {
    for (const wrong of ['', SECRET, 'Bearer ', `Bearer ${SECRET}x`]) expect((await ask(wrong)).status).toBe(401)
    expect(probeModelKey).not.toHaveBeenCalled()
  })

  it('must be set, and long enough', async () => {
    for (const weak of ['', 'short']) {
      runtimeConfig.monitoringSecret = weak
      expect((await ask(`Bearer ${weak}`)).status).toBe(404)
    }
  })
})
