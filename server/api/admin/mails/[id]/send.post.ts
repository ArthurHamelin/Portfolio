import { isNuxtError } from 'nuxt/server'
import { idParams } from '../../../../../shared/admin/fields'
import { mailSending } from '../../../../../shared/admin/mailInputs'
import { writeAudit } from '../../../../utils/audit'
import { defineAdminHandler } from '../../../../utils/defineAdminHandler'
import { sendApplicationMail } from '../../../../utils/sendApplicationMail'

// Sends the e-mail he has just confirmed, after a check of the passkey (Specs 21 and 22).
export default defineAdminHandler({ params: idParams, body: mailSending, fresh: true }, async (event, { params, body }) => {
  const { seen, ...next } = body
  try {
    const { state } = await sendApplicationMail(params.id, seen, next)
    // Never to whom: the log outlives an objection. Without an answer of the mail server it may have left, so the log says that it did.
    await writeAudit(event, 'mail.sent', undefined, state === 'failed' ? 'refused' : 'ok')
    return { state }
  }
  catch (error) {
    if (isNuxtError(error) && error.status === 409) await writeAudit(event, 'mail.sent', undefined, 'refused')
    throw error
  }
})
