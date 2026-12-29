import { createError, defineEventHandler, getQuery, setResponseStatus, useRuntimeConfig } from 'nuxt/server'
import type { HealthReport } from '../../shared/monitoring'
import { withoutDetails } from '../utils/areaErrors'
import { readHealth } from '../utils/health'
import { carriesSecret, isStrongSecret } from '../utils/sentSecret'

// The state of the services (Spec 21, “Monitoring”), for the screen of app/pages/monitoring.vue and for a monitoring
// tool, which only needs the status: 200 when all is well, 503 when a service failed. The database is left out unless
// `?database=true` asks for it: a tool that calls every few minutes would keep it awake, and billed, all month.
export default defineEventHandler((event): Promise<HealthReport> => withoutDetails(async () => {
  const { monitoringSecret } = useRuntimeConfig()
  if (!isStrongSecret(monitoringSecret)) throw createError({ status: 404, message: 'Not found' })
  if (!carriesSecret(event, monitoringSecret)) throw createError({ status: 401, message: 'Unauthorized' })
  const report = await readHealth(getQuery(event).database === 'true')
  setResponseStatus(event, report.isHealthy ? 200 : 503)
  return report
}))
