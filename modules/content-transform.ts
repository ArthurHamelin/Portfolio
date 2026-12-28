import { join } from 'node:path'
import { defineNuxtModule } from '@nuxt/kit'
import { imageSizeFromFile } from 'image-size/fromFile'
import { micromark } from 'micromark'

/** What the transforms read of `path.yaml`: the recommendations of each step. */
interface PathContent { path?: { recommendations?: { consent?: string }[] }[] }

/** One media item of a project, whose size is added at build. */
interface Media { image?: string, poster?: string, width?: number, height?: number }

/** What the transforms read of `projects.yaml`: each project's description, by locale, and its media. */
interface ProjectsContent { projects?: { description: Record<string, string>, media?: Media[] }[] }

/** Prepares the content at build, once Nuxt Content has parsed each file and before anything reaches a page. */
export default defineNuxtModule({
  meta: { name: 'content-transform' },
  /**
   * Hooks each collection's transform on the parsing of its file.
   * @param _options The module options (none).
   * @param nuxt The Nuxt instance.
   */
  setup(_options, nuxt) {
    // After a change here, delete `.data/content`: Nuxt Content keeps the parsed files there.
    nuxt.hook('content:file:afterParse', async ({ collection, content }) => {
      if (collection.name === 'path') dropConsents(content as PathContent)
      if (collection.name === 'projects') {
        renderDescriptions(content as ProjectsContent)
        await measureMedia(content as ProjectsContent, join(nuxt.options.rootDir, 'public'))
      }
    })
  },
})

/**
 * Drops the consent date of every recommendation: it proves the author's agreement to Arthur and never reaches a page
 * (Spec 20).
 * @param content The parsed `path.yaml`, changed in place.
 */
function dropConsents(content: PathContent) {
  for (const step of content.path ?? []) {
    for (const recommendation of step.recommendations ?? []) delete recommendation.consent
  }
}

/**
 * Turns the Markdown of the project descriptions into HTML (Spec 05: headings and styled text, no Markdown parser
 * shipped to the browser). micromark escapes raw HTML, so the YAML cannot inject markup.
 * @param content The parsed `projects.yaml`, changed in place.
 */
function renderDescriptions(content: ProjectsContent) {
  for (const project of content.projects ?? []) {
    project.description = Object.fromEntries(Object.entries(project.description).map(([locale, text]) => [locale, micromark(text)]))
  }
}

/**
 * Writes the size of every image and poster beside its URL: the gallery of a project shows them whole, so it needs
 * their shape before they load (Spec 05).
 * @param content The parsed `projects.yaml`, changed in place.
 * @param folder The folder the site serves its files from.
 */
async function measureMedia(content: ProjectsContent, folder: string) {
  for (const media of (content.projects ?? []).flatMap(project => project.media ?? [])) {
    const { width, height } = await imageSizeFromFile(join(folder, (media.image ?? media.poster)!))
    Object.assign(media, { width, height })
  }
}
