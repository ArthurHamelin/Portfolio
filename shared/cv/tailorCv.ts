import type { CvContent } from './buildCv'

/**
 * Keeps in the content of a CV the tools chosen for one job offer (Spec 23, “A CV for one offer”): in the skills, in the
 * stacks of the projects and in the keywords of the steps. `buildCv` then works as for the eight files.
 * @param content The content files.
 * @param tools The ids of the tools to keep, from `skills.yaml`.
 * @returns The content, where the tools left out are in no list. What Arthur wrote in sentences stays as it is.
 */
export function tailorCv(content: CvContent, tools: readonly string[]): CvContent {
  const kept = new Set(tools)
  const skills = content.skills.skills.filter(({ id }) => kept.has(id))
  const leftOut = new Set(content.skills.skills.filter(({ id }) => !kept.has(id)).map(({ label }) => label.toLowerCase()))
  /**
   * Takes the tools left out of a list of keywords; the other words are no tools and stay.
   * @param words The keywords, in one language.
   * @returns Those to print.
   */
  const keptWords = (words: string[]) => words.filter(word => !leftOut.has(word.toLowerCase()))
  return {
    ...content,
    skills: { ...content.skills, skills },
    projects: { ...content.projects, projects: content.projects.projects.map(project => ({ ...project, stack: project.stack.filter(id => kept.has(id)) })) },
    path: { ...content.path, path: content.path.path.map(step => ({ ...step, keywords: step.keywords && { fr: keptWords(step.keywords.fr), en: keptWords(step.keywords.en) } })) },
    // The usual choice of the one-page files gives way to this one.
    cv: { ...content.cv, onePage: { ...content.cv.onePage, skills: [] } },
  }
}
