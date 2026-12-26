<script setup lang="ts">
import type { LetterBlock, LetterList, LetterRow } from '#shared/admin/letterRows'

// The cover letters and their base paragraphs (Spec 26; mockup V2 board AdminLettres): the letter that waits for him first,
// then all of them in groups, those to finish before those ready to leave and those sent. The tab shown is in the address
// and the words searched are not, as for the applications.
const { t } = useI18n()
const words = useAdminDate()
const route = useRoute()

const tab = computed<'letters' | 'blocks'>({
  get: () => route.query.vue === 'paragraphes' ? 'blocks' : 'letters',
  set: value => navigateTo({ query: value === 'blocks' ? { vue: 'paragraphes' } : {} }, { replace: true }),
})
const typed = ref('')
const search = useSettled(typed)
const { data, rows, state, load, more } = useAdminList<LetterRow, LetterList>('letters', () => ({ search: search.value.trim() || undefined }))
const { data: blocks, state: blocksState, load: loadBlocks } = useAdminData<LetterBlock[]>('letter-blocks')
/** Both are asked at once, and shown together. */
const pageState = computed(() => (['failed', 'loading'] as const).find(name => state.value === name || blocksState.value === name) ?? 'ready')

/** Asks again for what failed. */
function retry() {
  if (state.value === 'failed') load()
  if (blocksState.value === 'failed') loadBlocks()
}

const total = computed(() => Object.values(data.value?.counts ?? {}).reduce((sum, count) => sum + count, 0))
/** The first day: nothing to search nor to sort yet. */
const isFirstDay = computed(() => total.value === 0 && !search.value.trim())
const tabs = computed(() => [
  { value: 'letters' as const, label: t('admin.letters.tab.letters'), count: total.value },
  { value: 'blocks' as const, label: t('admin.letters.tab.blocks'), count: blocks.value?.length ?? 0 },
])
/**
 * The letter that waits for him: the one to finish, else the one ready to leave. The list comes sorted that way, so the
 * first page always holds it.
 */
const waiting = computed(() => search.value.trim() ? undefined : rows.value.find(({ state }) => state !== 'sent'))

/** Shows every letter again. */
function showAll() {
  typed.value = search.value = ''
}

const marked = shallowRef<LetterRow>()
const isMarking = ref(false)

/**
 * Asks the day a letter was sent.
 * @param letter The letter.
 */
function markSent(letter: LetterRow) {
  marked.value = letter
  isMarking.value = true
}

const isChoosing = ref(false)
const source = shallowRef<LetterRow>()

/**
 * Asks for the application of a new letter.
 * @param letter The letter to copy, if there is one.
 */
function choose(letter?: LetterRow) {
  source.value = letter
  isChoosing.value = true
}

const blockList = useTemplateRef('blockList')
/**
 * Draws what the link of a line leads to. Both drawings are named on the card above: the module that collects the icons
 * reads the attributes, not this.
 * @param row The letter.
 * @returns The pen for a letter to finish, the page for a letter sent.
 */
const openIcon = (row: LetterRow) => row.state === 'draft' ? 'pen-line' : 'file-text'

// Where it stands comes right after its application, and each line ends with the one thing to do with it.
const columns = computed<AdminColumn[]>(() => [
  { key: 'application', label: t('admin.letters.column.application'), width: '34%', card: 'title' },
  { key: 'standing', label: t('admin.letters.column.standing'), width: '22%', card: 'line' },
  { key: 'look', label: t('admin.letters.column.look'), width: '18%', card: 'hidden' },
  { key: 'action', label: t('admin.letters.column.action'), width: '26%', card: 'line', isLabelHidden: true },
])
</script>

<template>
  <AdminPage
    :title="t('admin.menu.letters')"
    :what="t('admin.letters.what')"
    :state="pageState"
    @retry="retry"
  >
    <template #lead>
      {{ t('admin.letters.lead') }}
    </template>
    <template #actions>
      <!-- The card of the letter that waits holds the primary button of the screen: this one stands back then. -->
      <AdminButton
        :look="tab === 'letters' && waiting ? 'outline' : 'primary'"
        icon="plus"
        :label="t(tab === 'letters' ? 'admin.letters.new' : 'admin.letters.blocks.new')"
        @click="tab === 'letters' ? choose() : blockList?.edit()"
      />
    </template>
    <AdminFirst
      v-if="tab === 'letters' && waiting"
      class="letters__first"
      :title="t(`admin.letters.todo.${waiting.state === 'draft' ? 'finish' : 'send'}.title`, { company: waiting.company })"
      :label="t('admin.letters.todo.label')"
    >
      <NuxtLink :to="`/admin/candidatures/${waiting.applicationId}`">{{ waiting.jobTitle }}</NuxtLink>. {{ lastGestureText(waiting, words) }}.
      <template v-if="waiting.state === 'exported'">
        {{ t('admin.letters.todo.send.why') }}
      </template>
      <template #actions>
        <AdminButton
          v-if="waiting.state === 'draft'"
          look="primary"
          icon="pen-line"
          :to="`/admin/lettres/${waiting.id}`"
          :label="t('admin.letters.todo.finish.action')"
        />
        <template v-else>
          <AdminButton
            icon="file-text"
            :to="`/admin/lettres/${waiting.id}`"
            :label="t('admin.letters.todo.send.open')"
          />
          <AdminButton
            look="primary"
            icon="check"
            :label="t('admin.letters.todo.send.action')"
            @click="markSent(waiting)"
          />
        </template>
      </template>
    </AdminFirst>
    <AdminFirst
      v-else-if="tab === 'letters' && data && !isFirstDay && !search.trim()"
      calm
      class="letters__first"
      :title="t('admin.letters.todo.none.title')"
      :label="t('admin.letters.todo.label')"
    >
      {{ t('admin.letters.todo.none.why') }}
    </AdminFirst>
    <div class="letters__bar">
      <AdminSegment
        v-model="tab"
        :label="t('admin.letters.show')"
        :options="tabs"
      />
      <AdminToolbar
        v-if="tab === 'letters' && !isFirstDay"
        v-model:search="typed"
        class="letters__toolbar"
        :label="t('admin.letters.search')"
        :placeholder="t('admin.letters.searchHint')"
      />
    </div>
    <template v-if="tab === 'letters'">
      <AdminEmpty
        v-if="isFirstDay"
        :title="t('admin.letters.empty.title')"
        :text="t('admin.letters.empty.text')"
      />
      <AdminEmpty
        v-else-if="!rows.length"
        search
        :title="t('admin.letters.none.title')"
        :text="t('admin.applications.none.search', { search: search.trim() })"
      >
        <AdminButton
          :label="t('admin.applications.none.all')"
          @click="showAll"
        />
      </AdminEmpty>
      <template v-else>
        <AdminTable
          :label="t('admin.letters.list')"
          :columns="columns"
          :rows="rows"
          :group-of="row => row.state"
          :group-label="group => t(`admin.letters.group.${group}`)"
        >
          <template #application="{ row }">
            <NuxtLink
              class="letters__application"
              :to="`/admin/lettres/${row.id}`"
            >
              {{ row.company }}
            </NuxtLink><small>{{ row.contact ? t('admin.letters.for', { job: row.jobTitle, contact: row.contact }) : row.jobTitle }}</small>
          </template>
          <template #standing="{ row }">
            {{ lastGestureText(row, words) }}
          </template>
          <template #look="{ row }">
            <span :lang="row.language">{{ t(`admin.letters.language.${row.language}`) }}</span><small>{{ t(`admin.letters.style.${row.style}`) }}</small>
          </template>
          <template #action="{ row }">
            <span class="letters__acts">
              <AdminButton
                v-if="row.state === 'exported'"
                small
                icon="check"
                :label="t('admin.letters.act.exported')"
                :aria-label="t('admin.letters.actFor.exported', { company: row.company })"
                @click="markSent(row)"
              />
              <AdminButton
                v-else
                small
                :icon="openIcon(row)"
                :to="`/admin/lettres/${row.id}`"
                :label="t(`admin.letters.act.${row.state}`)"
                :aria-label="t(`admin.letters.actFor.${row.state}`, { company: row.company })"
              />
              <AdminButton
                small
                icon="copy"
                :aria-label="t('admin.letters.duplicate', { company: row.company })"
                @click="choose(row)"
              />
            </span>
          </template>
        </AdminTable>
        <!-- The board has no such line: it comes with a second page only. -->
        <AdminPager
          v-if="total > rows.length"
          :text="t('admin.letters.shown', { shown: rows.length, total }, rows.length)"
          :next-label="t('admin.letters.next')"
          :has-next="!!data?.next"
          :more="more"
        />
      </template>
    </template>
    <LetterBlocks
      ref="blockList"
      class="letters__blocks"
      :blocks="blocks ?? []"
      :only-defaults="tab === 'letters'"
      @changed="loadBlocks"
    />
    <LetterApplication
      v-model:open="isChoosing"
      :source="source"
    />
    <LetterSent
      v-if="marked"
      v-model:open="isMarking"
      :letter="marked"
      @marked="load"
    />
  </AdminPage>
</template>

<style lang="scss" scoped>
.letters__bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.625rem;
  align-items: center;
  margin-bottom: 0.625rem;
}

// The search stands on the line of the tabs, as on the board.
.letters__toolbar {
  display: contents;
}

.letters__first {
  margin-bottom: 1rem;
}

.letters__acts {
  display: flex;
  gap: 0.375rem;
  justify-content: flex-end;
}

.letters__application {
  display: block;
  color: var(--ui-text-highlighted);
  font-weight: 700;
}

.letters__blocks {
  margin-top: 0.75rem;
}

@media (width <= 43.75rem) {
  .letters__bar {
    gap: 0.5rem;
  }

  // On a card the buttons take the line: the one that does something as wide as it gets.
  .letters__acts {
    justify-content: flex-start;
    margin-top: 0.5rem;

    > :first-child {
      flex: 1;
    }
  }
}
</style>
