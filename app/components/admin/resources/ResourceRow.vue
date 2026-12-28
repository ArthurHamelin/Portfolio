<script setup lang="ts">
import { matching, type Resource, type ResourceLocale, type ResourceTheme } from '#shared/admin/resources'

// A file that carries Arthur's image, as one line (Spec 30, mockup V2 `.rs`): a small picture to know it by, its name,
// and one link per format, in the language and the theme chosen at the top of the screen.
const props = defineProps<{
  resource: Resource
  /** What kind of drawing it is; the kit and the card have none. */
  kind?: string
  language: ResourceLocale
  theme: ResourceTheme
}>()
const { t } = useI18n()

const hasAddress = ref(false)
const isChoosable = computed(() => props.resource.files.some(file => file.hasAddress))
const chosen = computed(() => ({ language: props.language, theme: props.theme, hasAddress: hasAddress.value }))
const files = computed(() => matching(props.resource.files, chosen.value))
const preview = computed(() => matching(props.resource.previews, chosen.value)[0])
const details = computed(() => [props.kind, props.resource.size, props.resource.note].filter(Boolean).join(' · ') || files.value[0]?.name)
</script>

<template>
  <li class="resource">
    <!-- The ground that suits the file, whatever the theme of the screen: a dark file has light strokes. -->
    <span
      class="resource__well"
      :data-ground="preview?.theme"
    >
      <img
        v-if="preview"
        :src="`/api/admin/resources/${preview.id}`"
        :alt="resource.alt"
        :width="preview.width"
        :height="preview.height"
        loading="lazy"
        decoding="async"
      >
    </span>
    <span class="resource__text">
      <b>{{ resource.title }}</b>
      <span>{{ files.length ? details : t('admin.resources.missing') }}</span>
    </span>
    <label
      v-if="isChoosable"
      class="resource__option"
    >
      <input
        v-model="hasAddress"
        type="checkbox"
      >
      {{ t('admin.resources.address') }}
    </label>
    <span class="resource__links">
      <AdminButton
        v-for="file in files"
        :key="file.id"
        small
        icon="download"
        external
        :href="`/api/admin/resources/${file.id}`"
        :download="file.name"
        :aria-label="t('admin.resources.download', { title: resource.title, format: file.format.toUpperCase() })"
        :label="file.format.toUpperCase()"
      />
    </span>
  </li>
</template>

<style lang="scss" scoped>
.resource {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
  align-items: center;
  min-height: 3.75rem;
  padding: 0.375rem 0;
  border-top: 1px solid var(--ui-border);
  font-size: 0.875rem;
}

.resource__well {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 4.5rem;
  height: 3rem;
  padding: 0.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.375rem;
  background: var(--ui-bg-elevated);

  &[data-ground="light"] {
    background: var(--ui-color-neutral-100);
  }

  &[data-ground="dark"] {
    background: var(--ui-color-neutral-900);
  }

  img {
    width: auto;
    max-width: 100%;
    height: auto;
    max-height: 100%;
    object-fit: contain;
  }
}

.resource__text {
  flex: 1 1 10rem;
  min-width: 0;
  overflow-wrap: anywhere;

  b {
    display: block;
    color: var(--ui-text-highlighted);
  }

  span {
    display: block;
    color: var(--ui-text-muted);
    font-size: 0.78125rem;
  }
}

.resource__option {
  display: flex;
  gap: 0.375rem;
  align-items: center;
  min-height: 1.5rem;
  font-size: 0.8125rem;
  cursor: pointer;
}

.resource__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  justify-content: flex-end;

  @media (width <= 43.75rem) {
    flex: 1 1 100%;
    justify-content: flex-start;
  }
}
</style>
