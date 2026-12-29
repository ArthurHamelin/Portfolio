import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findMarkers, findMissingFiles, findMissingLetters, readContent } from '../../modules/content-guard/guard'
import { pathSchema, type Step } from '../../shared/content/path'
import { selectPosts, type Post } from '../../shared/content/posts'
import { checkReferences, type Content } from '../../shared/content/schemas'
import { hasCrew, isAbroad, orderedSteps, parallelTitles, recommendationsOf, sceneOf } from '../../shared/content/steps'
import { linkPreviews, outOfRange } from '../../shared/linkPreviews'
import { detailView, documentTitle, homePath, sharingTags } from '../../shared/seo'

const { content: real } = readContent('.')

/**
 * A folder of its own that holds a copy of the content.
 * @returns The folder's path.
 */
function copyOfContent(): string {
  const folder = mkdtempSync(join(tmpdir(), 'content-'))
  cpSync('content', join(folder, 'content'), { recursive: true })
  return folder
}

/**
 * Parses steps through the schema of the path.
 * @param steps The steps, over the smallest valid one.
 * @returns The parsed steps.
 */
const stepsOf = (steps: object[]): Step[] => pathSchema.parse({ path: steps.map(step => ({ kind: 'job', title: { fr: 'titre', en: 'title' }, start: '2020-01', ...step })) }).path

/**
 * The errors of one step.
 * @param step The step, over the smallest valid one.
 * @returns One `field: message` line per error.
 */
const errorsOf = (step: object) => pathSchema.safeParse({ path: [{ id: 'one', kind: 'job', title: { fr: 't', en: 't' }, start: '2020', ...step }] }).error?.issues.map(issue => `${issue.path.slice(2).join('.')}: ${issue.message}`)

describe('the guard of the content (Spec 14)', () => {
  it('names the file and the field of what the schemas refuse, and the file it cannot read', () => {
    const folder = copyOfContent()
    writeFileSync(join(folder, 'content/social.yaml'), 'github: not-a-link\nlinkedin: null\ninstagram: null\n')
    writeFileSync(join(folder, 'content/profile.yaml'), '[]')
    writeFileSync(join(folder, 'content/cv.yaml'), 'photo: [')
    const { errors, content } = readContent(folder)
    expect(errors).toHaveLength(3)
    expect(errors.find(error => error.startsWith('content/social.yaml: github: '))).toBeDefined()
    expect(errors.find(error => error.startsWith('content/profile.yaml: (root): '))).toBeDefined()
    expect(errors.find(error => error.startsWith('content/cv.yaml: '))).toBeDefined()
    expect(content.path.path).toHaveLength(real.path.path.length)
  })

  it('finds a marker in a rendered value and in the texts, never in a hidden step', () => {
    const folder = mkdtempSync(join(tmpdir(), 'texts-'))
    mkdirSync(join(folder, 'i18n/locales'), { recursive: true })
    writeFileSync(join(folder, 'i18n/locales/fr.json'), '{\n  "title": "[TO PROVIDE]"\n}')
    const path = stepsOf([{ id: 'shown', start: '[TO PROVIDE]' }, { id: 'gone', start: '[TO PROVIDE]', hidden: true }])
    expect(findMarkers({ path: { path } } as Content, folder)).toEqual(['content/path.yaml: path.0.start', 'i18n/locales/fr.json: line 2'])
    expect(findMarkers({ path: { path: [] } } as unknown as Content, join(folder, 'nowhere'))).toEqual([])
  })

  it('asks for the public letter of a shown step, and for the eight CVs once they can be there', () => {
    const letter = { role: { fr: 'r', en: 'r' }, consent: '2026-12-16', letter: 'public', file: '/recommendations/nobody.pdf' }
    const path = stepsOf([{ id: 'shown', recommendations: [letter] }, { id: 'gone', hidden: true, recommendations: [letter] }, { id: 'none' }])
    expect(findMissingLetters({ path: { path } } as Content, '.')).toEqual(['content/path.yaml: path.0.recommendations.0.file: /recommendations/nobody.pdf does not exist (step "shown")'])
    const empty = mkdtempSync(join(tmpdir(), 'cvs-'))
    expect(findMissingFiles(empty)).toHaveLength(8)
    expect(findMissingFiles(empty, true)).toEqual([])
  })
})

describe('the links between the content files', () => {
  it('are all good in the real content', () => expect(checkReferences(real)).toEqual([]))

  it('are named one by one when they point to nothing', () => {
    const [project] = real.projects.projects
    const [skill] = real.skills.skills
    const [interest] = real.interests.interests
    expect(checkReferences({
      ...real,
      projects: { projects: [{ ...project!, id: 'known', step: 'nowhere', stack: ['nothing'] }] },
      skills: { skills: [{ ...skill!, id: 'tool', projects: ['known', 'lost'] }] },
      interests: { ...real.interests, interests: [{ ...interest!, step: 'nowhere' }] },
      cv: { ...real.cv, onePage: { ...real.cv.onePage, steps: ['nowhere'], projects: ['known'], skills: ['nothing'] } },
    })).toEqual([
      'content/projects.yaml: projects.0.step: unknown step "nowhere"',
      'content/projects.yaml: projects.0.stack.0: unknown skill "nothing"',
      'content/skills.yaml: skills.0.projects.1: unknown project "lost"',
      'content/interests.yaml: interests.0.step: unknown step "nowhere"',
      'content/cv.yaml: onePage.steps.0: unknown step "nowhere"',
      'content/cv.yaml: onePage.skills.0: unknown skill "nothing"',
    ])
  })
})

describe('the rules of a step (Spec 06)', () => {
  const recommendation = { role: { fr: 'r', en: 'r' }, consent: '2026-12-16' }

  it('keeps `awarded` for the studies', () => {
    expect(errorsOf({ awarded: true })).toEqual(['awarded: only for education steps'])
    expect(errorsOf({ awarded: true, kind: 'education' })).toBeUndefined()
  })

  it('wants the file of a public letter, and a quote in one language at least', () => {
    expect(errorsOf({ recommendations: [{ ...recommendation, letter: 'public' }] })).toEqual(['recommendations.0.file: required when the letter is public'])
    expect(errorsOf({ recommendations: [{ ...recommendation, letter: 'on-request' }] })).toBeUndefined()
    expect(errorsOf({ recommendations: [{ ...recommendation, quote: {} }] })).toEqual(['recommendations.0.quote: a quote needs at least one language'])
    expect(errorsOf({ recommendations: [{ ...recommendation, quote: { en: 'Good' } }] })).toBeUndefined()
  })

  it('wants the lists of the two languages to be as long', () => {
    expect(errorsOf({ keywords: { fr: ['un', 'deux'], en: ['one'] } })).toEqual(['keywords: fr and en must have the same number of entries'])
  })

  it('keeps the order of the file for the steps of the same dates', () => {
    expect(orderedSteps(stepsOf([{ id: 'one' }, { id: 'two' }, { id: 'three' }])).map(step => step.id)).toEqual(['one', 'two', 'three'])
  })

  it('tells the drawing, the crew, the country and the recommendations of a step', () => {
    const [school, job, abroad] = stepsOf([
      { id: 'school', kind: 'education', end: '2021', recommendations: [{ ...recommendation, quote: { fr: 'Bien' } }] },
      { id: 'job', scene: 'plant', place: { city: 'Nantes', country: 'FR' }, start: '2021', end: '2021' },
      { id: 'abroad', kind: 'internship', place: { city: 'Riga', country: 'LV' }, start: '2022' },
    ]) as [Step, Step, Step]
    expect([school, job, abroad].map(sceneOf)).toEqual(['school', 'plant', undefined])
    expect([school, job, abroad].map(hasCrew)).toEqual([false, true, false])
    expect([school, job, abroad].map(isAbroad)).toEqual([false, false, true])
    expect(recommendationsOf([abroad, job, school]).map(({ step }) => step.id)).toEqual(['school'])
    expect(parallelTitles([school, job, abroad], school, 'en')).toBe('title')
  })
})

describe('the views of an item and their tags (Spec 29)', () => {
  const site = { name: 'Arthur', image: { path: '/og.png', alt: 'Boat' } }

  it('take the title of an item without a kind or a summary for both', () => {
    const [step] = stepsOf([{ id: 'one' }])
    expect(detailView(step!, 'en', site)).toEqual({ ...site, title: 'title', description: 'title' })
    const project = { ...real.projects.projects[0]!, id: 'app', title: { fr: 'Appli', en: 'App' }, kind: undefined }
    expect(detailView(project, 'fr', site)).toMatchObject({ title: 'Appli', image: { path: '/og/project-app-fr.png', alt: 'Appli. Arthur.' } })
    expect(detailView(project, 'fr', { name: 'Arthur' }).image).toBeUndefined()
  })

  it('name no image in a build without the files, and the card is then the small one', () => {
    const [preview] = linkPreviews(real, { fr: 'a', en: 'b' }, false)
    const written = JSON.stringify(sharingTags(preview!.view))
    expect(written).not.toContain('image')
    expect(written).toContain('{"name":"twitter:card","content":"summary"}')
    expect(sharingTags({ title: 't', description: 'd', name: 'n', path: '/' })).toContainEqual({ property: 'og:url', content: 'https://arthurhamelin.fr' })
  })

  it('say when a results page would cut them', () => {
    const view = { title: 'Title', name: 'Name', path: '/', description: 'x'.repeat(140) }
    expect(outOfRange(view)).toBe(false)
    expect(outOfRange({ ...view, title: 'x'.repeat(60) })).toBe(true)
    expect(outOfRange({ ...view, description: 'short' })).toBe(true)
    expect(outOfRange({ ...view, description: 'x'.repeat(161) })).toBe(true)
    expect(documentTitle({ ...view, isHome: true })).toBe('Title')
    expect([homePath('en', 'step', 'a b'), homePath('fr', 'step'), homePath('fr')]).toEqual(['/en?step=a%20b', '/', '/'])
  })
})

it('keeps the posts without a date last, in the order of the file', () => {
  const posts = [['one', '[TO PROVIDE]'], ['two', '2026-01-01'], ['three', '[TO PROVIDE]']].map(([id, date]) => ({ id, date, pinned: true }) as Post)
  expect(selectPosts(posts).pinned.map(post => post.id)).toEqual(['two', 'one', 'three'])
})
