import { createError, defineEventHandler, useRuntimeConfig } from 'nuxt/server'
import { decodedPath } from '../utils/areaPath'
import { isStrongSecret } from '../utils/sentSecret'

// The monitoring screen exists only with its secret (Spec 21, “Monitoring”), whether the private area is open or not:
// it must still answer when the database, so the sign-in, does not. Under another spelling (`/Monitoring`), which the
// page router accepts, it would miss its headers, which go by the exact path.
export default defineEventHandler((event) => {
  if (!/^(?:\/(?:en|fr))?\/monitoring(?:\/|$)/.test(decodedPath(event.url.pathname))) return
  if (event.url.pathname !== '/monitoring' || !isStrongSecret(useRuntimeConfig().monitoringSecret)) throw createError({ status: 404, message: 'Not found' })
})
