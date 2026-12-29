import { setTimeout as wait } from 'node:timers/promises'
import { sql } from 'drizzle-orm'
import { useRuntimeConfig } from 'nuxt/server'
import { SERVICES } from '../../shared/monitoring'
import type { HealthReport, Service, ServiceHealth } from '../../shared/monitoring'
import { useDatabase } from './database'
import { probeModelKey } from './modelKey'
import { checkMailbox } from './sendMail'

/** The time a service has to answer, in milliseconds: a database asleep takes a few seconds to wake up. */
const ANSWER_LENGTH = 9_000

/** How long a report is given again, in milliseconds: whoever asks in a loop does not reach the services each time. */
const REPORT_LENGTH = 10_000

/**
 * Asks the database for the smallest answer there is.
 * @returns False when no database is set.
 */
async function checkDatabase(): Promise<boolean> {
  if (!useRuntimeConfig().databaseUrl) return false
  await useDatabase().execute(sql`select 1`)
  return true
}

/**
 * Asks Anthropic whether the key of the language model is accepted, which costs nothing.
 * @returns False when no key is set.
 */
async function checkModel(): Promise<boolean> {
  const { apiKey } = useRuntimeConfig().anthropic
  if (!apiKey) return false
  const answer = await probeModelKey(apiKey)
  if (answer !== 'accepted') throw Object.assign(new Error('No use of the model'), { code: answer.toUpperCase() })
  return true
}

/**
 * Reaches the server that counts the visits, without counting one: any answer that is not a failure of its own will do.
 * @returns False when this build does not count the visits.
 */
async function checkAnalytics(): Promise<boolean> {
  const { umamiHost } = useRuntimeConfig()
  if (!umamiHost) return false
  const { status, body } = await fetch(umamiHost, { redirect: 'manual', signal: AbortSignal.timeout(ANSWER_LENGTH) })
  await body?.cancel()
  if (status >= 500) throw Object.assign(new Error('Server error'), { status })
  return true
}

/** The check of each service: false when it is not set, an error when it does not answer as it should. */
const CHECKS: Record<Service, () => Promise<boolean>> = {
  database: checkDatabase,
  mail: checkMailbox,
  model: checkModel,
  analytics: checkAnalytics,
}

/**
 * Sums up an error by its codes: its message may quote an address, a user name or a key.
 * @param error What was thrown.
 * @returns For example “EAUTH 535”; the kind of the error when it has no code.
 */
function reasonOf(error: unknown): string {
  // Drizzle and `fetch` wrap the error that says why.
  const { code, responseCode, status, name } = ((error as { cause?: unknown }).cause ?? error) as { code?: string, responseCode?: number, status?: number, name?: string }
  return [code, responseCode, status].filter(Boolean).join(' ') || name || 'Error'
}

/**
 * Gives up on a service that takes too long.
 * @returns Never: it throws at the end of the time.
 */
async function giveUp(): Promise<never> {
  await wait(ANSWER_LENGTH, undefined, { ref: false })
  throw Object.assign(new Error('Too slow'), { code: 'TIMEOUT' })
}

/**
 * Checks one service.
 * @param service The service.
 * @returns Its state.
 */
async function checkService(service: Service): Promise<ServiceHealth> {
  const start = performance.now()
  try {
    const isSet = await Promise.race([CHECKS[service](), giveUp()])
    return { service, state: isSet ? 'ok' : 'off', milliseconds: isSet ? Math.round(performance.now() - start) : null, reason: null }
  }
  catch (error) {
    return { service, state: 'failed', milliseconds: Math.round(performance.now() - start), reason: reasonOf(error) }
  }
}

/**
 * Checks the services, all at once.
 * @param isWaking Whether the database is among them.
 * @returns The report.
 */
async function checkServices(isWaking: boolean): Promise<HealthReport> {
  const checkedAt = new Date().toISOString()
  const services = await Promise.all(SERVICES.filter(service => isWaking || service !== 'database').map(checkService))
  return { isHealthy: services.every(({ state }) => state !== 'failed'), checkedAt, services }
}

/** The last report with the database, and the last one without. */
const last = new Map<boolean, { asked: number, report: Promise<HealthReport> }>()

/**
 * The state of the services (Spec 21, “Monitoring”): the last report while it is recent, a new one otherwise.
 * @param isWaking Whether to ask the database too: it is billed for five minutes each time it is woken up, so a tool that
 * asks all day must do without.
 * @returns The report.
 */
export function readHealth(isWaking: boolean): Promise<HealthReport> {
  const known = last.get(isWaking)
  if (known && Date.now() - known.asked <= REPORT_LENGTH) return known.report
  const report = checkServices(isWaking)
  last.set(isWaking, { asked: Date.now(), report })
  return report
}
