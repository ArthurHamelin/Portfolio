import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readContent } from '../../modules/content-guard/guard'
import { llmsTxt } from '../../modules/llms-txt/text'

const { content } = readContent(process.cwd())

/**
 * Writes the file of a language from the real content.
 * @param lang The language.
 * @param changed The content files to replace.
 * @returns The file's text.
 */
const write = (lang: 'fr' | 'en', changed: Partial<typeof content> = {}) =>
  llmsTxt({ ...content, ...changed }, JSON.parse(readFileSync(`i18n/locales/${lang}.json`, 'utf8')), lang)

describe('llms.txt (Spec 15)', () => {
  it.each(['fr', 'en'] as const)('follows the format: one title, a summary, then sections of links only (%s)', (lang) => {
    const [facts, ...sections] = write(lang).split(/^## .+$/m)
    expect(facts).toMatch(/^# Arthur Hamelin\n\n> .+\n/)
    expect(facts!.match(/^# /gm)).toHaveLength(1)
    expect(sections).toHaveLength(4)
    for (const section of sections) {
      for (const line of section.trim().split('\n')) expect(line).toMatch(/^- \[[^\]]+\]\((https:\/\/|mailto:)[^)]+\)(: .+)?$/)
    }
  })

  it.each(['fr', 'en'] as const)('names every project, visible step and tool, with no hole left (%s)', (lang) => {
    const text = write(lang)
    for (const project of content.projects.projects) expect(text).toContain(`?project=${project.id})`)
    for (const step of content.path.path) expect(text.includes(`?step=${step.id})`)).toBe(!step.hidden)
    for (const skill of content.skills.skills) expect(text).toContain(skill.label)
    expect(text).not.toMatch(/undefined|\{\w+\}/)
  })

  it('leaves out the hidden steps and what only the legal notice shows', () => {
    const [step, ...others] = content.path.path
    expect(write('fr', { path: { path: [{ ...step!, hidden: true }, ...others] } })).not.toContain(`?step=${step!.id})`)
    expect(write('fr')).not.toContain(content.legal.publisher.phone)
    expect(write('fr')).not.toContain(content.legal.publisher.siret)
  })

  it('writes a step and a project that say little', () => {
    const [step] = content.path.path
    const [project] = content.projects.projects
    const text = write('en', {
      path: { path: [{ ...step!, id: 'bare', summary: undefined, organization: undefined, place: undefined }] },
      projects: { projects: [{ ...project!, id: 'bare', kind: undefined, stack: [] }] },
    })
    expect(text).toMatch(/\?step=bare\): [^\n]+\.\n/)
    expect(text).toContain(`?project=bare): ${project!.summary.en}\n`)
  })

  it('says nothing of the availability while its date is a marker', () => {
    expect(write('en')).toContain('Available from')
    expect(write('en', { availability: { ...content.availability, until: '[TO PROVIDE]' } })).not.toContain('Available from')
  })
})
