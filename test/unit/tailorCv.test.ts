import { describe, expect, it } from 'vitest'
import { readContent } from '../../modules/content-guard/guard'
import { cvChoiceQuery, cvFileTitle, readCvChoice } from '../../app/utils/adminCvChoice'
import { buildCv } from '../../shared/cv/buildCv'
import { CV_FILES } from '../../shared/cv/files'
import { tailorCv } from '../../shared/cv/tailorCv'

// A CV for one job offer (Spec 23), with the real content.

const { content } = readContent('.')
const skills = content.skills.skills
const chosen = ['typescript', 'nuxt', 'docker']
const labels = skills.filter(({ id }) => chosen.includes(id)).map(({ label }) => label)

describe('tailorCv', () => {
  it.each(CV_FILES)('leaves the other tools out of every list of $id', (file) => {
    const cv = buildCv(tailorCv(content, chosen), { ...file, builtOn: '2026-12-29' })
    expect(cv.skills.flatMap(({ tools }) => tools)).toEqual(labels)
    const known = new Set(skills.map(({ label }) => label))
    const listed = [...cv.projects.flatMap(({ stack }) => stack), ...[...cv.experience, ...cv.education].flatMap(({ keywords }) => keywords), ...cv.educationKeywords]
    expect(listed.filter(word => known.has(word) && !labels.includes(word))).toEqual([])
    // Only the lists change: his steps, his projects and his sentences are those of the usual file.
    const usual = buildCv(content, { ...file, builtOn: '2026-12-29' })
    expect({ ...cv, skills: [], educationKeywords: [], experience: cv.experience.map(({ paragraphs, bullets }) => [paragraphs, bullets]), projects: cv.projects.map(({ id }) => id), education: cv.education.length })
      .toEqual({ ...usual, skills: [], educationKeywords: [], experience: usual.experience.map(({ paragraphs, bullets }) => [paragraphs, bullets]), projects: usual.projects.map(({ id }) => id), education: usual.education.length })
  })

  it('keeps the keywords that are no tool', () => {
    const { path } = tailorCv(content, []).path
    expect(path.flatMap(step => step.keywords?.fr ?? [])).toContain('Pilotage de MonOrga')
    expect(content.path.path.flatMap(step => step.keywords?.fr ?? [])).toContain('Nuxt')
    expect(path.flatMap(step => step.keywords?.fr ?? [])).not.toContain('Nuxt')
  })
})

describe('the address of a choice', () => {
  const known = skills.map(({ id }) => id)

  it('goes and comes back', () => {
    const choice = { locale: 'en', style: 'ats', length: 'full', tools: chosen } as const
    const found = readCvChoice(cvChoiceQuery({ ...choice, tools: [...chosen] }), known, [])
    expect({ ...found, tools: [...found.tools].sort() }).toEqual({ ...choice, tools: [...chosen].sort() })
    expect(cvFileTitle(choice)).toBe('arthur-hamelin-cv-ats-full-en')
  })

  it('holds known values only, and the usual tools when it names none', () => {
    expect(readCvChoice({ langue: 'de', style: ['site'], outils: 'cobol,nuxt,nuxt' }, known, chosen)).toEqual({ locale: 'fr', style: 'site', length: 'one-page', tools: ['nuxt'] })
    expect(readCvChoice({}, known, ['nuxt']).tools).toEqual(['nuxt'])
    expect(readCvChoice({ outils: '' }, known, ['nuxt']).tools).toEqual([])
  })
})
