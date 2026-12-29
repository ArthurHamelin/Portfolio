import { CV_FILES, CV_LENGTHS, CV_LOCALES, CV_STYLES } from '#shared/cv/files'
import type { CvVariant } from '#shared/cv/files'

/** The CV he makes for one offer: which look, and which tools. */
export interface CvChoice extends CvVariant { tools: string[] }

/** What an address holds of a choice. */
type ChoiceQuery = Record<string, unknown>

/**
 * Reads a choice in an address: nothing of it is kept on the server, so the address carries it from the screen to the
 * page that prints, and back.
 * @param query The query of the address.
 * @param known The ids of every tool, in their order.
 * @param usual The tools of the one-page files, taken when the address names none.
 * @returns The choice; whatever the address holds, only known values come out.
 */
export function readCvChoice(query: ChoiceQuery, known: readonly string[], usual: readonly string[]): CvChoice {
  /**
   * Reads one value among those allowed.
   * @param name Its name in the address.
   * @param values The values allowed; the first one stands for anything else.
   * @returns The value.
   */
  const pick = <Value extends string>(name: string, values: readonly Value[]) => values.find(value => value === query[name]) ?? values[0]!
  const named = typeof query.outils === 'string' ? query.outils.split(',') : usual
  return { locale: pick('langue', CV_LOCALES), style: pick('style', CV_STYLES), length: pick('longueur', CV_LENGTHS), tools: known.filter(id => named.includes(id)) }
}

/**
 * Writes a choice for an address.
 * @param choice The choice.
 * @returns The query.
 */
export const cvChoiceQuery = (choice: CvChoice): Record<string, string> => ({ langue: choice.locale, style: choice.style, longueur: choice.length, outils: choice.tools.join(',') })

/**
 * Names the file of a CV, as the title of the page that prints it: the browser proposes it.
 * @param variant Its style, length and language.
 * @returns The name of the same file of the build, without its extension.
 */
export const cvFileTitle = (variant: CvVariant): string =>
  CV_FILES.find(({ id }) => id === `${variant.style}-${variant.length}-${variant.locale}`)!.fileName.replace(/\.pdf$/, '')
