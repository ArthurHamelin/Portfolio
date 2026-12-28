<script setup lang="ts">
import type { CvsAnswer } from '#shared/admin/cvs'
import { CV_FILES, CV_LOCALES, type CvLocale } from '#shared/cv/files'

// The CV screen (Spec 23, mockup V2 board AdminCV): the eight files of the running version, which it shows and does not
// change. First where they stand, then one line per file with what the build checked and its two actions. A preview is
// drawn by the components the file was printed from, with the content it was printed with.
const { t, te } = useI18n()
const { day } = useAdminDate()
const { data, state, load } = useAdminData<CvsAnswer>('cvs')

const locale = ref<CvLocale>('fr')
const languages = CV_LOCALES.map(value => ({ value, label: t(`admin.cvs.languages.${value}`) }))
const rows = computed(() => CV_FILES.filter(file => file.locale === locale.value).flatMap(({ id, style, length }) => {
  const printed = data.value?.files.find(file => file.id === id)
  if (!printed) return []
  const kind = `${style}-${length}`
  return [{
    ...printed,
    title: t(`admin.cvs.styles.${style}`),
    length: t(`admin.cvs.lengths.${length}`),
    note: te(`admin.cvs.notes.${kind}`) ? t(`admin.cvs.notes.${kind}`) : '',
    pagesText: t('admin.cvs.pages', { n: printed.pages }, printed.pages),
  }]
}))
type Row = typeof rows.value[number]

const shown = shallowRef<Row>()
const isShowing = ref(false)

/**
 * Opens the first page of a file.
 * @param row The file.
 */
function preview(row: Row) {
  shown.value = row
  isShowing.value = true
}

/** What the build checked: a file that fails one of them is never packed, so all of them are true here. */
const CHECKS = ['onePage', 'text', 'ats', 'private', 'complete'] as const
const columns = computed<AdminColumn[]>(() => [
  { key: 'style', label: t('admin.cvs.column.style'), width: '38%', card: 'title' },
  { key: 'length', label: t('admin.cvs.column.length'), width: '16%', card: 'line' },
  { key: 'checks', label: t('admin.cvs.column.checks'), width: '16%', card: 'aside' },
  { key: 'actions', label: t('admin.cvs.column.actions'), width: '30%', card: 'line', isLabelHidden: true },
])
</script>

<template>
  <AdminPage
    :title="t('admin.menu.cvs')"
    :what="t('admin.cvs.what')"
    :state="state"
    @retry="load"
  >
    <template #actions>
      <AdminButton
        icon="sparkles"
        to="/admin/cv/offre"
        :label="t('admin.cvs.offer.open')"
      />
      <AdminSegment
        v-model="locale"
        :label="t('admin.cvs.language')"
        :options="languages"
      />
    </template>
    <template #lead>
      {{ t('admin.cvs.lead') }}
    </template>
    <AdminEmpty
      v-if="!rows.length"
      :title="t('admin.cvs.none.title')"
      :text="t('admin.cvs.none.text')"
    />
    <template v-else>
      <AdminFirst
        calm
        class="cvs__first"
        :title="t('admin.cvs.todo.title')"
        :label="t('admin.cvs.todo.label')"
      >
        {{ t('admin.cvs.todo.why', { day: data?.builtOn ? day(data.builtOn) : '' }) }}
      </AdminFirst>
      <AdminTable
        :label="t('admin.cvs.list')"
        :columns="columns"
        :rows="rows"
        :group-of="() => locale"
        :group-label="group => t(`admin.cvs.group.${group}`)"
      >
        <template #style="{ row }">
          <b>{{ row.title }}</b><small class="cvs__file">{{ row.fileName }}</small>
        </template>
        <template #length="{ row }">
          {{ row.length }}<small>{{ row.pagesText }}<template v-if="row.note"> · {{ row.note }}</template></small>
        </template>
        <template #checks>
          <AdminChip
            look="dark"
            :label="t('admin.cvs.ready')"
          />
        </template>
        <template #actions="{ row }">
          <span class="cvs__acts">
            <AdminButton
              small
              icon="file-text"
              :label="t('admin.cvs.preview')"
              :aria-label="t('admin.cvs.previewNamed', { file: row.fileName })"
              @click="preview(row)"
            />
            <AdminButton
              small
              icon="download"
              :href="`/api/admin/cvs/${row.id}`"
              external
              :download="row.fileName"
              :aria-label="t('admin.cvs.downloadNamed', { file: row.fileName })"
              :label="t('admin.cvs.download')"
            />
          </span>
        </template>
      </AdminTable>
      <details class="cvs__checks">
        <summary>{{ t('admin.cvs.checks.summary') }}</summary>
        <ul class="cvs__list">
          <li
            v-for="check in CHECKS"
            :key="check"
            class="admin-check admin-check--done"
          >
            <AdminIcon name="check" />
            {{ t(`admin.cvs.checks.${check}`) }}
          </li>
        </ul>
      </details>
      <AdminDialog
        v-if="shown"
        v-model:open="isShowing"
        :title="shown.title + ', ' + shown.length.toLowerCase()"
      >
        <p class="cvs__about">
          {{ t('admin.cvs.previewNote') }}
        </p>
        <!-- A picture of the file: its links and its headings are not those of this screen. -->
        <div
          class="cvs__preview"
          aria-hidden="true"
          inert
        >
          <div class="cvs__sheet">
            <CvPages :document="shown.document" />
          </div>
        </div>
        <div class="cvs__close">
          <AdminButton
            :label="t('admin.close')"
            @click="isShowing = false"
          />
        </div>
      </AdminDialog>
    </template>
  </AdminPage>
</template>

<style lang="scss" scoped src="./cv.scss"></style>
