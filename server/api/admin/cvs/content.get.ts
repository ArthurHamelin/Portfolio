import { useRuntimeConfig } from 'nuxt/server'
import siteContent from '#mail-content'
import type { CvTailoring } from '../../../../shared/admin/cvTailoring'
import { countDrafts } from '../../../repositories/letterDrafts'
import { defineAdminHandler } from '../../../utils/defineAdminHandler'

// What a CV made for one offer is drawn from (Spec 23): the browser draws it, so that a tool ticked shows at once.
export default defineAdminHandler({}, async (): Promise<CvTailoring> => {
  const { profile, contact, availability, social, path, projects, skills, interests, cv } = siteContent
  return {
    content: { profile, contact, availability, social, path, projects, skills, interests, cv },
    today: useRuntimeConfig().anthropic.apiKey ? await countDrafts('cv.tailored') : null,
  }
})
