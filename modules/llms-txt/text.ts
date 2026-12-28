import { longDate, stepDates } from '../../app/utils/dates'
import type { Step } from '../../shared/content/path'
import type { Content } from '../../shared/content/schemas'
import { orderedSteps } from '../../shared/content/steps'
import { homePath, midSentence, SITE_URL } from '../../shared/seo'

/** The two languages of the site. */
export type Lang = 'fr' | 'en'

/** What the file is written from: what the pages show, without the legal notice, the CVs nor the recommendations. */
export type LlmsContent = Pick<Content, 'profile' | 'contact' | 'availability' | 'social' | 'path' | 'projects' | 'skills' | 'interests'>

/** The texts of `i18n/locales/` the file borrows from the pages, so that it needs none of its own. */
export interface LlmsWords {
  seo: { description: string }
  nav: { path: string, projects: string, contact: string, language: string }
  scene: { today: string }
  kind: Record<string, string>
  skillSection: { title: string, groups: Record<string, string> }
  availability: Record<string, string>
}

/** The file of each language: the one under `/en` covers the pages under `/en` (llmstxt.org, “subpath”). */
export const LLMS_PATH = { fr: '/llms.txt', en: '/en/llms.txt' } as const

/**
 * Fills the parameters of an i18n text, outside of Vue.
 * @param text The text, with its `{name}` parameters.
 * @param values The value of each parameter.
 * @returns The text.
 */
const filled = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_match, name: string) => values[name] ?? '')

/**
 * The date from which Arthur is available. It never says “now”: the file is written at build and must stay true after.
 * @param availability The content of `availability.yaml`.
 * @param words The texts of the language.
 * @param lang The language.
 * @returns The sentence, or nothing while the date is a marker.
 */
function availabilityLine(availability: Content['availability'], words: LlmsWords, lang: Lang): string {
  if (availability.until.startsWith('[')) return ''
  const kinds = new Intl.ListFormat(lang, { type: 'disjunction' }).format(availability.openTo.map(kind => words.availability[kind]!))
  return `${filled(words.availability.from!, { date: longDate(availability.until, lang), kinds })}.`
}

/**
 * The line of a step: its link, what it was, where and when, then its summary.
 * @param step A visible step.
 * @param words The texts of the language.
 * @param lang The language.
 * @returns The line.
 */
function stepLine(step: Step, words: LlmsWords, lang: Lang): string {
  const dates = stepDates(step, { locale: lang, today: words.scene.today, long: true }).map(date => date.text).join(' – ')
  const facts = [words.kind[step.kind], step.organization?.name, step.place?.city, dates].filter(Boolean).join(', ')
  return `- [${step.title[lang]}](${SITE_URL}${homePath(lang, 'step', step.id)}): ${facts}. ${step.summary?.[lang] ?? ''}`.trimEnd()
}

/**
 * Writes the `llms.txt` of a language (Spec 15), in the format of https://llmstxt.org: a title, a summary, the facts,
 * then sections of links. The facts stand in the file itself: a model often reads nothing else.
 * @param content The content files.
 * @param words The texts of the language.
 * @param lang The language.
 * @returns The file's text, in Markdown.
 */
export function llmsTxt(content: LlmsContent, words: LlmsWords, lang: Lang): string {
  const { profile, contact, availability, social, path, projects, skills, interests } = content
  const labels = new Map(skills.skills.map(skill => [skill.id, skill.label]))
  const tools = Object.entries(words.skillSection.groups).map(([category, name]) =>
    `- ${name}: ${skills.skills.filter(skill => skill.category === category).map(skill => skill.label).join(', ')}`)
  const works = projects.projects.map((project) => {
    const kind = project.kind && `${project.kind[lang]}. `
    const stack = project.stack.length ? ` (${project.stack.map(id => labels.get(id)).join(', ')})` : ''
    return `- [${project.title[lang]}](${SITE_URL}${homePath(lang, 'project', project.id)}): ${kind ?? ''}${project.summary[lang]}${stack}`
  })
  const profiles = Object.entries({ GitHub: social.github, LinkedIn: social.linkedin, Instagram: social.instagram })
    .filter(([, url]) => url).map(([name, url]) => `- [${name}](${url})`)
  return [
    `# ${profile.name}`,
    `> ${filled(words.seo.description, { name: profile.name, role: midSentence(profile.role[lang]), location: profile.location[lang] })}`,
    interests.about?.[lang],
    contact.intro[lang],
    availabilityLine(availability, words, lang),
    `### ${words.skillSection.title}`,
    tools.join('\n'),
    `## ${words.nav.path}`,
    // The latest step first, as in a CV.
    orderedSteps(path.path).reverse().map(step => stepLine(step, words, lang)).join('\n'),
    `## ${words.nav.projects}`,
    works.join('\n'),
    `## ${words.nav.contact}`,
    [`- [${contact.email}](mailto:${contact.email})`, ...profiles].join('\n'),
    `## ${words.nav.language}`,
    lang === 'fr' ? `- [English](${SITE_URL}${LLMS_PATH.en})` : `- [Français](${SITE_URL}${LLMS_PATH.fr})`,
  ].filter(Boolean).join('\n\n') + '\n'
}
