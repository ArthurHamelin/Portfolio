<script setup lang="ts">
import { DAILY_CHOICE_CAP, PAGE_BOUND } from '#shared/admin/cvTailoring'
import type { ChoiceRefusal, CvTailoring, ToolChoice } from '#shared/admin/cvTailoring'
import { OFFER_BOUND } from '#shared/admin/letterDrafting'
import { buildCv } from '#shared/cv/buildCv'
import { CV_LENGTHS, CV_LOCALES, CV_STYLES } from '#shared/cv/files'
import { tailorCv } from '#shared/cv/tailorCv'
import { cvWords } from '#shared/cv/words'

// A CV for one job offer (Spec 23): the model proposes the tools to show, he corrects them, and the preview follows. The
// CV itself is printed by its own page, as a letter is.
const { t } = useI18n()
const route = useRoute()
const { request } = useAdminArea()
const { data, state, load } = useAdminData<CvTailoring>('cvs/content')

const choice = ref<CvChoice>()
const today = ref<number | null>(null)

/** The tools by family, as the CV writes them. */
const families = computed(() => {
  const labels = cvWords('fr').groups as Record<string, string>
  const groups = Map.groupBy(data.value?.content.skills.skills ?? [], ({ category }) => category)
  return [...groups].map(([id, tools]) => ({ id, label: labels[id] ?? id, tools, kept: tools.filter(tool => choice.value?.tools.includes(tool.id)).length }))
})
/** The families unfolded: those that keep a tool when a choice arrives. Unticking the last one must not fold it under his hand. */
const unfolded = ref<string[]>([])
/** Unfolds the families that keep a tool. */
function openKept() {
  unfolded.value = families.value.filter(({ kept }) => kept).map(({ id }) => id)
}
watch(data, (loaded) => {
  if (!loaded) return
  today.value = loaded.today
  choice.value ??= readCvChoice(route.query, loaded.content.skills.skills.map(({ id }) => id), loaded.content.cv.onePage.skills)
  openKept()
}, { immediate: true })
const total = computed(() => data.value?.content.skills.skills.length ?? 0)

const offer = ref('')
const page = ref('')
const isAsking = ref(false)
const refusal = ref<ChoiceRefusal | 'address' | 'empty'>()
const proposal = ref<{ count: number, isPageMissing: boolean }>()

/**
 * Counts one more choice of the day: one asked in vain counts too, since it may be billed.
 * @returns The new count.
 */
const countOne = () => (today.value = Math.min((today.value ?? 0) + 1, DAILY_CHOICE_CAP))

/**
 * Reads why no tool was chosen.
 * @param error What the request threw.
 * @returns The refusal of the route; without one, the address is wrong or the site did not answer.
 */
function refusalOf(error: unknown): ChoiceRefusal | 'address' {
  const { status, data: answer } = error as { status?: number, data?: { data?: { refusal?: ChoiceRefusal } } }
  const known = answer?.data?.refusal
  if (known && known !== 'cap' && known !== 'key') countOne()
  return known ?? (status === 400 ? 'address' : 'failed')
}

/** Asks the model for the tools, which then replace those ticked. */
async function propose() {
  proposal.value = undefined
  refusal.value = offer.value.trim() || page.value.trim() ? undefined : 'empty'
  if (refusal.value || isAsking.value) return
  isAsking.value = true
  try {
    const { tools, isPageRead } = await request<ToolChoice>('cvs/choice', { method: 'POST', body: { offer: offer.value, page: withScheme(page.value) } })
    choice.value!.tools = tools
    openKept()
    proposal.value = { count: tools.length, isPageMissing: isPageRead === false }
    countOne()
  }
  catch (error) {
    if (!(error instanceof PasskeyDismissed)) refusal.value = refusalOf(error)
  }
  isAsking.value = false
}

/**
 * Completes an address typed without its beginning.
 * @param address What he typed.
 * @returns The address; empty when there is none.
 */
function withScheme(address: string): string {
  const typed = address.trim()
  return !typed || /^[a-z]+:/i.test(typed) ? typed : `https://${typed}`
}

const document = computed(() => data.value && choice.value && buildCv(tailorCv(data.value.content, choice.value.tools), { ...choice.value, builtOn: todayInParis() }))
const overflow = ref(0)
const isPrintable = computed(() => !!choice.value?.tools.length && !overflow.value)

/** Opens the page that prints, after the choice is written in this address: coming back finds it again. */
async function openPrint() {
  if (!isPrintable.value) return
  const query = cvChoiceQuery(choice.value!)
  await navigateTo({ path: route.path, query }, { replace: true })
  await navigateTo({ path: '/admin/cv/imprimer', query })
}

const languages = CV_LOCALES.map(value => ({ value, label: t(`admin.cvs.languages.${value}`) }))
const styles = CV_STYLES.map(value => ({ value, label: t(`admin.cvs.offer.styles.${value}`) }))
const lengths = CV_LENGTHS.map(value => ({ value, label: t(`admin.cvs.lengths.${value}`) }))
</script>

<template>
  <AdminPage
    :title="t('admin.cvs.offer.title')"
    :what="t('admin.cvs.what')"
    :state="state"
    @retry="load"
  >
    <template #lead>
      <NuxtLink to="/admin/cv">{{ t('admin.menu.cvs') }}</NuxtLink> · {{ t('admin.cvs.offer.lead') }}
    </template>
    <div
      v-if="choice && document"
      class="offer"
    >
      <div class="offer__side">
        <AdminPanel
          icon="sparkles"
          :title="t('admin.cvs.offer.ask.title')"
        >
          <form
            v-if="today !== null"
            class="offer__form"
            novalidate
            @submit.prevent="propose"
          >
            <AdminField
              v-model="page"
              optional
              type="url"
              inputmode="url"
              autocomplete="off"
              :limit="PAGE_BOUND"
              :label="t('admin.cvs.offer.ask.page')"
              :hint="t('admin.cvs.offer.ask.pageHint')"
            />
            <AdminField
              v-model="offer"
              optional
              :rows="6"
              :limit="OFFER_BOUND"
              :label="t('admin.cvs.offer.ask.offer')"
            />
            <AdminMessage
              v-if="refusal"
              :text="t(`admin.cvs.offer.refusal.${refusal}`)"
            />
            <div class="offer__ask">
              <AdminButton
                type="submit"
                look="primary"
                icon="sparkles"
                :label="t('admin.cvs.offer.ask.action')"
                :pending="isAsking"
              />
              <small>{{ t('admin.cvs.offer.ask.today', { count: today, cap: DAILY_CHOICE_CAP }, today) }}</small>
            </div>
            <p
              class="offer__status"
              role="status"
            >
              <template v-if="isAsking">
                {{ t('admin.cvs.offer.ask.waiting') }}
              </template>
              <template v-else-if="proposal">
                {{ t('admin.cvs.offer.ask.done', { count: proposal.count }, proposal.count) }}
                <b v-if="proposal.isPageMissing">{{ t('admin.cvs.offer.ask.pageMissing') }}</b>
              </template>
            </p>
            <p class="offer__note">
              {{ t('admin.cvs.offer.ask.note') }}
            </p>
          </form>
          <AdminMessage
            v-else-if="data?.modelKey === 'refused'"
            :text="t('admin.modelKey.refused')"
          />
          <p
            v-else
            class="offer__note"
          >
            {{ t('admin.cvs.offer.ask.off') }}
          </p>
        </AdminPanel>
        <AdminPanel
          icon="list-checks"
          :title="t('admin.cvs.offer.tools.title')"
          :count="`${choice.tools.length} / ${total}`"
        >
          <details
            v-for="family in families"
            :key="family.id"
            class="offer__family"
            :open="unfolded.includes(family.id)"
          >
            <summary>{{ family.label }} <small>{{ t('admin.cvs.offer.tools.kept', { count: family.kept, total: family.tools.length }, family.kept) }}</small></summary>
            <div
              class="offer__tools"
              role="group"
              :aria-label="family.label"
            >
              <label
                v-for="tool in family.tools"
                :key="tool.id"
                class="offer__tool"
              >
                <input
                  v-model="choice.tools"
                  type="checkbox"
                  :value="tool.id"
                >
                {{ tool.label }}
              </label>
            </div>
          </details>
        </AdminPanel>
      </div>
      <AdminPanel
        class="offer__result"
        icon="file-text"
        :title="t('admin.cvs.offer.result.title')"
      >
        <div class="offer__look">
          <AdminSegment
            v-model="choice.locale"
            :label="t('admin.cvs.language')"
            :options="languages"
          />
          <AdminSegment
            v-model="choice.style"
            :label="t('admin.cvs.column.style')"
            :options="styles"
          />
          <AdminSegment
            v-model="choice.length"
            :label="t('admin.cvs.column.length')"
            :options="lengths"
          />
        </div>
        <AdminMessage
          v-if="overflow"
          :text="t('admin.cvs.offer.result.overflow')"
        />
        <AdminMessage
          v-else-if="!choice.tools.length"
          :text="t('admin.cvs.offer.result.none')"
        />
        <AdminButton
          class="offer__print"
          icon="printer"
          :label="t('admin.cvs.offer.result.action')"
          :aria-disabled="!isPrintable"
          @click="openPrint"
        />
        <p class="offer__note">
          {{ t('admin.cvs.offer.result.note') }}
        </p>
        <!-- A picture of the file: its links and its headings are not those of this screen. -->
        <div
          class="offer__preview"
          aria-hidden="true"
          inert
        >
          <div class="offer__sheet">
            <CvPages
              :document="document"
              @ready="overflow = $event.overflow"
            />
          </div>
        </div>
      </AdminPanel>
    </div>
  </AdminPage>
</template>

<style lang="scss" scoped src="./offre.scss"></style>
