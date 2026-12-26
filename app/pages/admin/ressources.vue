<script setup lang="ts">
import { DRAWING_GROUPS, type DrawingGroup, type Resource, type ResourceLocale, type ResourcesAnswer, type ResourceTheme } from '#shared/admin/resources'
import { CV_FILES, CV_LOCALES } from '#shared/cv/files'

// Every file that carries Arthur's image, in one place (Spec 30, mockup V2 board AdminRessources). The screen changes
// nothing: it shows the list written at build, as lines to search and to sort by family. The language and the theme are
// those of the files, kept for the visit.
const { t } = useI18n()
const { data, state, load } = useAdminData<ResourcesAnswer>('resources')

const FAMILIES = ['all', 'kit', 'card', 'cvs', 'drawings'] as const
type Family = typeof FAMILIES[number]
/** How many drawings the whole list shows before it is asked for the others. */
const FIRST_DRAWINGS = 6

const language = ref<ResourceLocale>('fr')
const theme = ref<ResourceTheme>('light')
const family = ref<Family>('all')
const search = ref('')
const languages = CV_LOCALES.map(value => ({ value, label: t(`admin.resources.languages.${value}`) }))
const themes = [
  { value: 'light' as const, icon: 'sun', label: t('admin.resources.themes.light') },
  { value: 'dark' as const, icon: 'moon', label: t('admin.resources.themes.dark') },
]
const query = computed(() => search.value.trim().toLowerCase())

/**
 * Says whether a line answers the search.
 * @param words What the line shows.
 * @returns Whether it holds what is searched.
 */
const isFound = (...words: (string | undefined)[]) => words.join(' ').toLowerCase().includes(query.value)

/**
 * Says what kind of drawing a resource is, on its line.
 * @param resource The resource.
 * @returns The kind, or nothing for the kit and the card.
 */
function kindOf(resource: Resource): string | undefined {
  return (DRAWING_GROUPS as readonly string[]).includes(resource.group) ? t(`admin.resources.kinds.${resource.group as DrawingGroup}`) : undefined
}

/**
 * Finds the resources of a family that answer the search.
 * @param groups The groups of the family.
 * @returns Them, in the order of the list.
 */
function found(groups: readonly string[]): Resource[] {
  return (data.value?.resources ?? []).filter(resource => groups.includes(resource.group) && isFound(resource.title, resource.size, resource.note, kindOf(resource)))
}

const archive = computed(() => data.value?.archive)
/** The four CVs of the language chosen; a version built without them says so on each line. */
const cvs = computed(() => CV_FILES.filter(({ locale }) => locale === language.value).map(({ id, style, length, fileName }) => {
  const printed = data.value?.cvs.find(file => file.id === id)
  return {
    id,
    fileName,
    title: t(`admin.cvs.titles.${style}-${length}`),
    text: printed ? `${fileName} · ${t('admin.cvs.pages', { n: printed.pages }, printed.pages)}` : t('admin.resources.missing'),
    isThere: Boolean(printed),
  }
}).filter(cv => isFound(cv.title, cv.fileName, 'cv')))
const drawings = computed(() => found(DRAWING_GROUPS))
/** The whole list shows the first drawings only: thirty of them would bury the rest. */
const isShort = computed(() => family.value === 'all' && !query.value && drawings.value.length > FIRST_DRAWINGS)
const sections = computed(() => [
  { key: 'kit' as const, resources: found(['kit']) },
  { key: 'card' as const, resources: found(['card']) },
  { key: 'cvs' as const, resources: [] },
  { key: 'drawings' as const, resources: isShort.value ? drawings.value.slice(0, FIRST_DRAWINGS) : drawings.value },
].map(section => ({
  ...section,
  title: t(`admin.resources.${section.key}`),
  count: section.key === 'cvs' ? cvs.value.length : section.key === 'drawings' ? drawings.value.length : section.resources.length,
})))
const shown = computed(() => sections.value.filter(section => section.count && (family.value === 'all' || family.value === section.key)))
const filters = computed(() => FAMILIES.map(key => ({
  key,
  label: t(`admin.resources.families.${key}`),
  count: key === 'all' ? sections.value.reduce((sum, section) => sum + section.count, 0) : sections.value.find(section => section.key === key)?.count ?? 0,
})))
</script>

<template>
  <AdminPage
    :title="t('admin.menu.resources')"
    :what="t('admin.resources.what')"
    :state="state"
    @retry="load"
  >
    <template #actions>
      <AdminSegment
        v-model="language"
        :label="t('admin.resources.language')"
        :options="languages"
      />
      <AdminSegment
        v-model="theme"
        :label="t('admin.resources.theme')"
        :options="themes"
      />
    </template>
    <template #lead>
      {{ t('admin.resources.lead') }}
    </template>
    <AdminToolbar
      v-model:search="search"
      v-model:filter="family"
      :label="t('admin.resources.search')"
      :placeholder="t('admin.resources.searchHint')"
      :filters-label="t('admin.resources.family')"
      :filters="filters"
    />
    <AdminEmpty
      v-if="!shown.length"
      :title="t('admin.resources.none.title')"
      :text="t('admin.resources.none.text')"
    />
    <section
      v-for="section in shown"
      :key="section.key"
      class="resources__section"
    >
      <div class="resources__head">
        <h2 class="resources__title">
          {{ section.title }}
          <span class="resources__count">{{ section.count }}</span>
        </h2>
        <AdminButton
          v-if="section.key === 'kit' && archive"
          small
          icon="archive"
          external
          :href="`/api/admin/resources/${archive.id}`"
          :download="archive.name"
          :aria-label="t('admin.resources.archiveNamed', { size: Math.ceil(archive.bytes / 1_000_000) })"
          :label="t('admin.resources.archive')"
        />
      </div>
      <ul class="admin-card resources__rows">
        <template v-if="section.key === 'cvs'">
          <AdminRow
            v-for="cv in cvs"
            :key="cv.id"
            :title="cv.title"
            :text="cv.text"
          >
            <AdminButton
              v-if="cv.isThere"
              small
              icon="download"
              external
              :href="`/api/admin/cvs/${cv.id}`"
              :download="cv.fileName"
              :aria-label="t('admin.cvs.downloadNamed', { file: cv.fileName })"
              :label="t('admin.cvs.download')"
            />
          </AdminRow>
        </template>
        <ResourceRow
          v-for="resource in section.resources"
          :key="resource.key"
          :resource="resource"
          :kind="kindOf(resource)"
          :language="language"
          :theme="theme"
        />
      </ul>
      <p
        v-if="section.key === 'cvs'"
        class="resources__note"
      >
        {{ t('admin.resources.cvChecks') }} <NuxtLink to="/admin/cv">
          {{ t('admin.menu.cvs') }}
        </NuxtLink>.
      </p>
      <p
        v-if="section.key === 'drawings' && isShort"
        class="resources__note"
      >
        <button
          type="button"
          class="admin-link"
          @click="family = 'drawings'"
        >
          {{ t('admin.resources.others', { n: drawings.length - FIRST_DRAWINGS }) }}
        </button>
      </p>
    </section>
    <p class="resources__letters">
      {{ t('admin.resources.letters') }} <NuxtLink to="/admin/lettres">
        {{ t('admin.menu.letters') }}
      </NuxtLink>.
    </p>
  </AdminPage>
</template>

<style lang="scss" scoped src="./ressources.scss"></style>
