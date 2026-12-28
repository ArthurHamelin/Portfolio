<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { Project } from '~/types/content'

// One visual of a project (Spec 05): the image, or the poster of the video, whole and never cropped, its caption under
// it. It opens the lightbox.
const props = defineProps<{ item: Project['media'][number], to: RouteLocationRaw, ratio: number, sizes: string }>()

const { t } = useI18n()
const lang = useLang()
const source = computed(() => 'video' in props.item ? props.item.poster : props.item.image)
</script>

<template>
  <NuxtLink
    class="project-visual"
    :to="to"
    :prefetch="false"
    aria-haspopup="dialog"
    :aria-label="t('video' in item ? 'projectModal.openVideo' : 'projectModal.openImage', { alt: item.alt[lang] })"
  >
    <span
      class="project-visual__frame"
      :style="{ aspectRatio: ratio }"
    >
      <img
        :src="thumbnailOf(source)"
        :srcset="srcsetOf(source, item.width)"
        :sizes="sizes"
        alt=""
        loading="lazy"
        decoding="async"
      >
      <span
        v-if="'video' in item"
        class="project-visual__play"
      >
        <UIcon name="i-lucide-play" />
      </span>
    </span>
    <span class="project-visual__caption">{{ item.alt[lang] }}</span>
  </NuxtLink>
</template>

<style lang="scss" scoped>
.project-visual {
  display: block;
  color: var(--ui-text-muted);
  text-decoration: none;
  cursor: zoom-in;

  &:focus-visible {
    outline: none;
  }
}

.project-visual__frame {
  position: relative;
  display: block;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: 0.5rem;
  background: var(--site-tint);
  transition: border-color 0.2s ease;

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    transition: transform 0.3s ease;
  }

  .project-visual:hover &,
  .project-visual:focus-visible & {
    border-color: var(--ui-primary);

    img {
      transform: scale(1.03);
    }
  }

  .project-visual:focus-visible & {
    box-shadow: 0 0 0 2px var(--ui-primary);
  }
}

.project-visual__play {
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

.project-visual__caption {
  display: block;
  margin-top: 0.45rem;
  font-size: 0.8125rem;
  line-height: 1.45;
  text-wrap: pretty;
}
</style>
