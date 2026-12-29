import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NuxtModule } from '@nuxt/schema'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { contentLastChange } from '../../config/contentLastChange'
import chunkHints from '../../modules/chunk-hints'
import printPages from '../../modules/print-pages'
import { packResources } from '../../modules/resources/list'

type Hook = (given: never) => void

/**
 * Sets up a module as Nuxt does, with the little of Nuxt it reads.
 * @param module The module.
 * @returns The hooks it asked for, by name.
 */
async function hooksOf(module: unknown): Promise<Map<string, Hook>> {
  const hooks = new Map<string, Hook>()
  /**
   * Notes a hook.
   * @param name Its name.
   * @param run What it runs.
   * @returns Nothing.
   */
  const hook = (name: string, run: Hook) => void hooks.set(name, run)
  await (module as NuxtModule)({}, { options: { rootDir: '/site' }, hook, hooks: { addHooks: vi.fn() } } as never)
  return hooks
}

afterEach(() => vi.unstubAllEnvs())

it('never prefetches a chunk, nor preloads the worker of the scene', async () => {
  const hooks = await hooksOf(chunkHints)
  const manifest = { page: { file: 'page.js', preload: true, prefetch: true }, scene: { file: 'worker-a1.js', preload: true, prefetch: true } }
  hooks.get('build:manifest')!(manifest as never)
  expect(manifest).toEqual({ page: { file: 'page.js', preload: true, prefetch: false }, scene: { file: 'worker-a1.js', preload: false, prefetch: false } })
})

describe('the pages the CVs are printed from', () => {
  it('are not in the build that goes live', async () => {
    vi.stubEnv('PRINT_PAGES', '')
    vi.stubEnv('E2E_FIXTURES', '')
    expect((await hooksOf(printPages)).size).toBe(0)
  })

  it.each([[undefined, 8], [{ routes: ['/other'] }, 9]])('are one page drawn eight times in the build that asks for them', async (prerender, count) => {
    vi.stubEnv('PRINT_PAGES', 'true')
    const hooks = await hooksOf(printPages)
    const pages: object[] = []
    hooks.get('pages:extend')!(pages as never)
    expect(pages).toMatchObject([{ path: '/print/cv/:variant', file: '/site/app/pages/print/cv/[variant].vue' }])
    const config = { prerender } as { prerender?: { routes?: string[] } }
    hooks.get('nitro:config')!(config as never)
    expect(config.prerender?.routes).toHaveLength(count)
  })
})

it('dates the content by its last commit, or today outside a checkout', () => {
  expect(contentLastChange()).toMatch(/^\d{4}-\d\d-\d\d$/)
  const today = new Date().toISOString().slice(0, 10)
  vi.stubEnv('PATH', '/nowhere')
  expect(contentLastChange()).toBe(today)
})

describe('the resources the build packs (Spec 30)', () => {
  const PICTURE = 'assets/brand/kit/apercus/logo.webp'

  /**
   * Makes a repository with one resource, whose files are as given.
   * @param files The files, by path.
   * @returns Its root.
   */
  function repository(files: Record<string, Buffer | string>): string {
    const root = mkdtempSync(join(tmpdir(), 'resources-'))
    const entries = { 'assets/brand/resources.yaml': 'kit:\n  - { key: logo, title: Logo }\ncard: []\nscene: []\ninterests: []\nbands: []\nprojects: []\n', 'assets/brand/kit/png/logo.png': 'a' }
    for (const [path, content] of Object.entries({ ...entries, ...files })) {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), content)
    }
    return root
  }

  /**
   * Writes the start of a WebP picture, up to its size.
   * @param kind Its form: `VP8 ` or `VP8X`.
   * @returns The picture, of 400 by 300 pixels.
   */
  function webp(kind: string): Buffer {
    const picture = Buffer.alloc(30)
    picture.write(kind, 12, 'latin1')
    if (kind === 'VP8X') {
      picture.writeUIntLE(399, 24, 3)
      picture.writeUIntLE(299, 27, 3)
    }
    else {
      picture.writeUInt16LE(400, 26)
      picture.writeUInt16LE(300, 28)
    }
    return picture
  }

  it.each(['VP8 ', 'VP8X'])('reads the size of a small picture (%s)', (kind) => {
    const { list } = packResources(repository({ [PICTURE]: webp(kind) }))
    expect(list.resources).toMatchObject([{ key: 'logo', alt: 'Logo', files: [{ name: 'logo.png', format: 'png' }], previews: [{ width: 400, height: 300 }] }])
  })

  it('stops the build on a picture it cannot read, a file nobody lists and a format it cannot serve', () => {
    expect(() => packResources(repository({ [PICTURE]: webp('VP8L') }))).toThrow('not in a form')
    expect(() => packResources(repository({ 'assets/brand/kit/png/other.png': 'a' }))).toThrow('no entry in assets/brand/resources.yaml for other.png')
    expect(() => packResources(repository({ 'assets/brand/kit/png/logo.bmp': 'a' }))).toThrow('does not know: logo.bmp')
  })
})
