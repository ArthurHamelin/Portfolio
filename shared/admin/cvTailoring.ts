import type { CvContent } from '../cv/buildCv'
import type { ModelKeyState } from './modelKey'

// A CV for one job offer (Spec 23): what its screen and its routes share.

/** How many times a day he can ask the model to choose, failures included: each may be billed. */
export const DAILY_CHOICE_CAP = 20

/** The longest address the web tool of the provider reads. */
export const PAGE_BOUND = 250

/** Why nothing was chosen; what was ticked is then as it was. */
export type ChoiceRefusal
  /** The cap of the day is reached. */
  = | 'cap'
  /** The page could not be read, and there was no text of an offer beside it. */
    | 'page'
  /** Nothing about a job or a company was found in what was given. */
    | 'nothing'
  /** The provider refuses the key: nothing can be asked until it is replaced. */
    | 'key'
  /** The model refused, was cut, was too slow, or could not be reached. */
    | 'failed'

/** What `POST /api/admin/cvs/choice` answers. */
export interface ToolChoice {
  /** The ids of the tools, all from `skills.yaml`, in its order. */
  tools: string[]
  /** Whether the page was read; null when no address was given. */
  isPageRead: boolean | null
}

/** What `GET /api/admin/cvs/content` answers: all a CV is made from. */
export interface CvTailoring {
  content: CvContent
  /** Whether the model can be asked. */
  modelKey: ModelKeyState
  /** The choices already asked for today; null without a key the provider accepts, when he ticks the tools himself. */
  today: number | null
}
