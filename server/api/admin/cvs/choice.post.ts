import { createError, useRuntimeConfig } from 'nuxt/server'
import siteContent from '#mail-content'
import { cvChoice } from '../../../../shared/admin/cvChoice'
import { DAILY_CHOICE_CAP } from '../../../../shared/admin/cvTailoring'
import type { ChoiceRefusal } from '../../../../shared/admin/cvTailoring'
import { readPeople, reserveDraft } from '../../../repositories/letterDrafts'
import { auditEntry } from '../../../utils/audit'
import { askTools } from '../../../utils/cvTools'
import { defineAdminHandler } from '../../../utils/defineAdminHandler'
import { readModelKeyState } from '../../../utils/modelKey'

/**
 * Makes a refusal the screen can explain.
 * @param status Its status.
 * @param refusal Why.
 * @returns The error.
 */
const refused = (status: number, refusal: ChoiceRefusal) => createError({ status, message: 'No tool was chosen', data: { refusal } })

// Has the model choose the tools of a CV for one offer, for him to correct (Spec 23). The offer and the address are used
// here and dropped: the audit log only says that a choice was asked.
export default defineAdminHandler({ body: cvChoice }, async (event, { body }) => {
  const { anthropic } = useRuntimeConfig()
  if (!anthropic.apiKey) throw createError({ status: 404, message: 'Not found' })
  // Before a choice of the day is spent.
  if (await readModelKeyState() === 'refused') throw refused(502, 'key')
  const people = body.offer ? await readPeople() : []
  if (!await reserveDraft(auditEntry(event, 'cv.tailored'), DAILY_CHOICE_CAP)) throw refused(409, 'cap')
  const choice = await askTools({ ...body, people }, siteContent.skills.skills, anthropic)
  if (!choice) throw refused(502, await readModelKeyState() === 'refused' ? 'key' : 'failed')
  // Without the page nor an offer, the model could only guess from the address.
  if (choice.isPageRead === false && !body.offer) throw refused(422, 'page')
  if (!choice.tools.length) throw refused(422, 'nothing')
  return choice
})
