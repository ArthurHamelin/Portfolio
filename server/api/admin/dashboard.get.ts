import { buildDashboard } from '../../utils/dashboard'
import { defineAdminHandler } from '../../utils/defineAdminHandler'
import { readModelKeyState } from '../../utils/modelKey'
import { countCvs } from '../../utils/printedCvs'

// The dashboard, in one query (Spec 28); the CVs are files of the server (Spec 23), and the key of the model is the provider's to judge.
export default defineAdminHandler({}, async () => {
  const [dashboard, cvs, modelKey] = await Promise.all([buildDashboard(new Date()), countCvs(), readModelKeyState()])
  return { ...dashboard, cvs, isModelKeyRefused: modelKey === 'refused' }
})
