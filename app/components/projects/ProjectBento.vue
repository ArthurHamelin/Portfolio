<script setup lang="ts">
import type { CSSProperties } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import type { Project } from '~/types/content'

// The visuals of a project (Spec 05): tiles of mixed sizes, each in the shape of its image. Under the mouse or the
// keyboard focus, a visual grows over the others, whole; a click opens the lightbox.
type Media = Project['media'][number]

const props = defineProps<{ media: Media[], to: (index: number) => RouteLocationRaw }>()

const { t } = useI18n()
const lang = useLang()
const bento = computed(() => layBento(props.media.map(ratioOf)))

/** The visual shown larger, and where. */
const zoom = ref<{ index: number, style: CSSProperties } | null>(null)

/** The width of a square visual shown larger, as a share of the bento: every shape then covers about the same area. */
const ZOOM_SIZE = 0.76
/** The space kept between a visual shown larger and the edges of the window, in pixels. */
const ZOOM_MARGIN = 12

/**
 * The file that stands for a media item: the image, or the poster of a video.
 * @param item The media item.
 * @returns Its URL.
 */
function sourceOf(item: Media): string {
  return 'video' in item ? item.poster : item.image
}

/**
 * The shape of a media item, known before it loads.
 * @param item The media item.
 * @returns Its width divided by its height; that of the captures for an unmeasured file.
 */
function ratioOf(item: Media): number {
  return item.width && item.height ? item.width / item.height : 1.6
}

/**
 * Where a tile stands in the bento.
 * @param index The tile's position, from 0.
 * @returns Its style.
 */
function placeOf(index: number): CSSProperties {
  const tile = bento.value.tiles[index]!
  return {
    left: `${tile.left * 100}%`,
    top: `${tile.top / bento.value.height * 100}%`,
    width: `${tile.width * 100}%`,
    height: `${tile.height / bento.value.height * 100}%`,
  }
}

/**
 * Shows a visual larger, centred on its tile, but always inside the bento and the visible part of the window.
 * @param index The visual's position, from 0.
 * @param link The link that fills its tile.
 */
function enlarge(index: number, link: HTMLElement) {
  const tile = link.getBoundingClientRect()
  const bounds = link.closest('ul')!.getBoundingClientRect()
  const view = (link.closest('[data-slot="body"]') ?? document.documentElement).getBoundingClientRect()
  const ratio = ratioOf(props.media[index]!)
  const highest = view.height - 2 * ZOOM_MARGIN
  const width = Math.min(bounds.width * ZOOM_SIZE * Math.sqrt(ratio), bounds.width, highest * ratio)
  // The first visual already has the whole width: nothing larger to show.
  if (width < tile.width * 1.05) {
    zoom.value = null
    return
  }
  const height = width / ratio
  const left = clamp(tile.left + (tile.width - width) / 2, bounds.left, bounds.right - width)
  const top = clamp(tile.top + (tile.height - height) / 2, view.top + ZOOM_MARGIN, view.bottom - ZOOM_MARGIN - height)
  zoom.value = {
    index,
    style: {
      'left': `${left - tile.left}px`,
      'top': `${top - tile.top}px`,
      'width': `${width}px`,
      'height': `${height}px`,
      // It grows out of its tile, or is there at once when motion is reduced.
      '--from': motionReduced() ? 'none' : `translate(${tile.left - left}px, ${tile.top - top}px) scale(${tile.width / width})`,
    } as CSSProperties,
  }
}

/**
 * Keeps a number between two others.
 * @param value The number.
 * @param lowest The smallest result.
 * @param highest The largest result.
 * @returns The number, or the bound it went over.
 */
function clamp(value: number, lowest: number, highest: number): number {
  return Math.max(lowest, Math.min(value, highest))
}

/**
 * Enlarges the visual under the mouse; a finger opens the lightbox directly.
 * @param index The visual's position, from 0.
 * @param event The pointer's arrival.
 */
function onPointer(index: number, event: PointerEvent) {
  if (event.pointerType === 'mouse') enlarge(index, event.currentTarget as HTMLElement)
}

/**
 * Enlarges the visual reached with the keyboard, not the one a click or the closed lightbox leaves focused.
 * @param index The visual's position, from 0.
 * @param event The arrival of the focus.
 */
function onFocus(index: number, event: FocusEvent) {
  const link = event.currentTarget as HTMLElement
  if (link.matches(':focus-visible')) enlarge(index, link)
}

/**
 * Puts a visual back in its tile.
 * @param index The visual's position, from 0.
 */
function shrink(index: number) {
  if (zoom.value?.index === index) zoom.value = null
}
</script>

<template>
  <ul
    class="project-bento"
    :style="{ aspectRatio: 1 / bento.height }"
    :aria-label="t('projectModal.media')"
  >
    <li
      v-for="(item, index) in media"
      :key="index"
      class="project-bento__tile"
      :class="{ 'project-bento__tile--zoomed': zoom?.index === index }"
      :style="placeOf(index)"
    >
      <NuxtLink
        class="project-bento__open"
        :to="to(index)"
        :prefetch="false"
        aria-haspopup="dialog"
        :aria-label="t('video' in item ? 'projectModal.openVideo' : 'projectModal.openImage', { alt: item.alt[lang] })"
        @pointerenter="onPointer(index, $event)"
        @pointerleave="shrink(index)"
        @focus="onFocus(index, $event)"
        @blur="shrink(index)"
        @click="shrink(index)"
      >
        <img
          class="project-bento__picture"
          :src="thumbnailOf(sourceOf(item))"
          :srcset="srcsetOf(sourceOf(item), item.width)"
          :sizes="`(min-width: 48rem) ${Math.ceil(bento.tiles[index]!.width * 32)}rem, ${Math.ceil(bento.tiles[index]!.width * 100)}vw`"
          alt=""
          loading="lazy"
          decoding="async"
        >
        <span
          v-if="'video' in item"
          class="project-bento__play"
          aria-hidden="true"
        >
          <UIcon name="i-lucide-play" />
        </span>
        <span
          v-if="zoom?.index === index"
          class="project-bento__zoom"
          :style="zoom.style"
          aria-hidden="true"
        >
          <!-- The small copy, already there, until the sharp one has loaded. -->
          <img
            class="project-bento__picture"
            :src="thumbnailOf(sourceOf(item))"
            alt=""
          >
          <img
            class="project-bento__picture"
            :src="thumbnailOf(sourceOf(item))"
            :srcset="srcsetOf(sourceOf(item), item.width)"
            sizes="32rem"
            alt=""
          >
          <span
            v-if="'video' in item"
            class="project-bento__play"
          >
            <UIcon name="i-lucide-play" />
          </span>
        </span>
      </NuxtLink>
    </li>
  </ul>
</template>

<style lang="scss" scoped>
.project-bento {
  position: relative;
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}

.project-bento__tile {
  position: absolute;

  &--zoomed {
    z-index: 1;
  }
}

.project-bento__open {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  border: 1px solid var(--ui-border);
  border-radius: 0.5rem;
  background: var(--site-tint);
  cursor: zoom-in;
  transition: border-color 0.2s ease;

  &:hover,
  &:focus-visible {
    border-color: var(--ui-primary);
    outline: none;
  }

  &:focus-visible {
    box-shadow: 0 0 0 2px var(--ui-primary);
  }
}

.project-bento__picture {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: calc(0.5rem - 1px);
  object-fit: cover;
}

// The pointer goes through it: the tiles it covers stay within reach.
.project-bento__zoom {
  position: absolute;
  border-radius: 0.5rem;
  background: var(--site-tint);
  box-shadow: 0 0 0 1px var(--ui-primary), 0 1.4rem 2.6rem -0.8rem var(--site-shadow);
  transform-origin: 0 0;
  pointer-events: none;
  animation: project-bento-grow 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes project-bento-grow {
  from {
    transform: var(--from);
  }
}

.project-bento__play {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3.25rem;
  height: 3.25rem;
  margin: -1.625rem;
  border-radius: 50%;
  background: var(--site-accent);
  color: var(--ui-color-neutral-900);
  font-size: 1.6rem;
}
</style>
