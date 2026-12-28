import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { defineNuxtModule } from '@nuxt/kit'
import { readContent } from '../content-guard/guard'
import { LLMS_PATH, llmsTxt } from './text'

/**
 * Writes `llms.txt` at build, one file per language (Spec 15): the site told in Markdown to language models.
 * Not the `nuxt-llms` module: it serves one file from texts typed in the configuration, or from Nuxt Content pages, when
 * everything here is YAML data in two languages.
 */
export default defineNuxtModule({
  meta: { name: 'llms-txt' },
  /**
   * Writes the files once the pages are prerendered.
   * @param _options The module options (none).
   * @param nuxt The Nuxt instance.
   */
  setup(_options, nuxt) {
    const root = nuxt.options.rootDir
    nuxt.hook('nitro:init', (nitro) => {
      // Before Nitro lists and compresses the public files, as modules/link-previews.ts.
      nitro.hooks.hook('prerender:done', () => {
        const { content } = readContent(root)
        for (const lang of ['fr', 'en'] as const) {
          const file = join(nitro.options.output.publicDir, LLMS_PATH[lang])
          mkdirSync(dirname(file), { recursive: true })
          writeFileSync(file, llmsTxt(content, JSON.parse(readFileSync(join(root, `i18n/locales/${lang}.json`), 'utf8')), lang))
        }
      })
    })
  },
})
