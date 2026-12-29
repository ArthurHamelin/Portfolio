import { createError, defineEventHandler, useRuntimeConfig } from 'nuxt/server'
import { alertRefusedModelKey } from '../../utils/alerts'
import { withoutDetails } from '../../utils/areaErrors'
import { isAreaOpen } from '../../utils/areaRequest'
import { purge } from '../../utils/purge'
import { carriesSecret } from '../../utils/sentSecret'

// Called once a day by the timer of Scaleway (infra/modules/site): a container that sleeps has no clock of its own. The
// timer has no session, only its secret; without it the route answers as if it did not exist (Spec 21, “Retention”).
export default defineEventHandler(event => withoutDetails(async () => {
  if (!isAreaOpen() || !carriesSecret(event, useRuntimeConfig().purgeSecret)) throw createError({ status: 404, message: 'Not found' })
  const report = await purge(new Date())
  // Counts only: the one trace of a run when nothing is read on the security screen.
  console.info('[purge]', JSON.stringify(report))
  // The only thing that runs every night: the key of the model is looked at here too (Spec 26).
  await alertRefusedModelKey()
  return report
}))
