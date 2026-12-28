<script setup lang="ts">
import type { Project } from '~/types/content'
import type { Step } from '#shared/content/path'

// The details of one project (Spec 05, mockup v9 board EtatProjet): its rich description beside its first visual,
// the others whole in a gallery under them, opened by `?project=<id>`. A visual opens the lightbox, `&image=<n>` counted from 1. An unknown project opens
// nothing.
type Media = Project['media'][number]

const props = defineProps<{ projects: Project[], path: Step[] }>()

const { t } = useI18n()
const route = useRoute()
const lang = useLang()
const labels = useSkillLabels()
const shown = useShownDetail('project', id => props.projects.find(project => project.id === id))

/** What stands above the title: the kind of project, and whether its access is restricted. */
const kicker = computed(() => [
  shown.value?.kind?.[lang.value],
  shown.value?.restricted && t('projectGrid.restricted'),
].filter(Boolean).join(', '))

/** The step the project belongs to: its short name (“Enedis”), and where and when for the head. */
const step = computed(() => {
  const found = props.path.find(candidate => candidate.id === shown.value?.step && !candidate.hidden)
  if (!found) return null
  const name = found.short?.[lang.value] ?? found.title[lang.value]
  const dates = stepDates(found, { locale: lang.value, today: t('scene.today') }).map(edge => edge.text).join(' – ')
  return { id: found.id, name, when: `${found.organization?.name ?? name}, ${dates}` }
})

/** The other visuals, after the one beside the text, with their place in the gallery. */
const gallery = computed(() => {
  const others = shown.value?.media.slice(1) ?? []
  const places = galleryPlaces(others.map(ratioOf))
  return others.map((item, index) => ({ item, ...places[index]! }))
})
const galleryList = useTemplateRef('galleryList')

/**
 * The shape of a media item, known before it loads.
 * @param item The media item.
 * @returns Its width divided by its height; that of the captures for an unmeasured file.
 */
function ratioOf(item: Media): number {
  return item.width && item.height ? item.width / item.height : 1.6
}

/** Brings the gallery into view: it is under the text, out of sight on a small window. */
function showGallery() {
  galleryList.value?.scrollIntoView({ behavior: motionReduced() ? 'auto' : 'smooth', block: 'start' })
}

/**
 * The URL of a media item in the lightbox, above this project (Spec 02).
 * @param index The item's position, from 0.
 * @returns The route.
 */
function lightboxOf(index: number) {
  return { query: { ...route.query, image: String(index + 1) }, hash: route.hash }
}
</script>

<template>
  <DetailModal
    name="project"
    wide
    :title="shown?.title[lang] ?? ''"
    :kicker="kicker"
  >
    <template #kicker>
      <span class="project-details__kicker">
        <span v-if="shown?.kind">{{ shown.kind[lang] }}</span>
        <span
          v-if="shown?.restricted"
          class="project-details__lock"
        ><UIcon
          name="i-lucide-lock"
          aria-hidden="true"
        />{{ t('projectGrid.restricted') }}</span>
      </span>
    </template>
    <template #head>
      <p
        v-if="step"
        class="project-details__organization"
      >
        {{ step.when }}
      </p>
    </template>
    <div
      v-if="shown"
      class="project-details"
    >
      <div class="project-details__intro">
        <div class="project-details__text">
          <p class="project-details__summary">
            {{ shown.summary[lang] }}
          </p>
          <!-- HTML made at build from the content's Markdown, with raw HTML escaped (modules/content-transform.ts). -->
          <!-- eslint-disable vue/no-v-html -->
          <div
            class="project-details__description"
            v-html="shown.description[lang]"
          />
          <!-- eslint-enable vue/no-v-html -->
          <ul
            v-if="shown.stack.length"
            class="project-details__tags"
            :aria-label="t('projectGrid.stack')"
          >
            <li
              v-for="skill in shown.stack"
              :key="skill"
            >
              {{ labels.get(skill) ?? skill }}
            </li>
          </ul>
          <p
            v-if="step"
            class="project-details__step"
          >
            <NuxtLink
              :to="{ query: { step: step.id }, hash: route.hash }"
              :prefetch="false"
            >
              {{ t('projectModal.step', { name: step.name }) }}
            </NuxtLink>
          </p>
        </div>
        <div class="project-details__side">
          <ProjectVisual
            v-if="shown.media[0]"
            :item="shown.media[0]"
            :to="lightboxOf(0)"
            :ratio="ratioOf(shown.media[0])"
            sizes="(min-width: 48rem) 32rem, 100vw"
          />
          <!-- No media yet: the card's drawing, never a broken image (Spec 05). -->
          <div
            v-else
            class="project-details__waiting"
          >
            <ProjectArt :name="shown.cover ?? 'waiting'" />
          </div>
          <p
            v-if="shown.restricted"
            class="project-details__note"
          >
            <UIcon
              name="i-lucide-info"
              aria-hidden="true"
            />
            {{ t('projectModal.restrictedNote') }}
          </p>
          <UButton
            v-if="gallery.length"
            class="project-details__more"
            variant="ghost"
            color="primary"
            trailing-icon="i-lucide-chevron-down"
            :label="t('projectModal.more', gallery.length)"
            @click="showGallery"
          />
        </div>
      </div>
      <ul
        v-if="gallery.length"
        ref="galleryList"
        class="project-details__gallery"
        :aria-label="t('projectModal.media')"
      >
        <li
          v-for="({ item, share, gaps }, index) in gallery"
          :key="index"
          class="project-details__place"
          :style="{ '--ratio': ratioOf(item), '--share': share, '--gaps': gaps }"
        >
          <ProjectVisual
            :item="item"
            :to="lightboxOf(index + 1)"
            :ratio="ratioOf(item)"
            :sizes="`(min-width: 48rem) ${Math.ceil(share * 59)}rem, ${ratioOf(item) > 1 ? 100 : 50}vw`"
          />
        </li>
      </ul>
      <!-- Inside the project's window: a nested dialog, so its layer opens above it and Esc closes it first. -->
      <ProjectLightbox
        :media="shown.media"
        :title="shown.title[lang]"
      />
    </div>
  </DetailModal>
</template>

<style lang="scss" scoped src="./ProjectModal.scss"></style>
