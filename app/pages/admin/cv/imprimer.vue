<script setup lang="ts">
import type { CvTailoring } from '#shared/admin/cvTailoring'
import { buildCv } from '#shared/cv/buildCv'
import { tailorCv } from '#shared/cv/tailorCv'

// A CV made for one offer, alone on its page (Spec 23): the browser prints it or saves it as a PDF, under the title of
// this page. Nothing is kept on the server: the address holds the choice.
const { t } = useI18n()
const route = useRoute()
const { data, state, load } = useAdminData<CvTailoring>('cvs/content')
const choice = computed(() => data.value && readCvChoice(route.query, data.value.content.skills.skills.map(({ id }) => id), data.value.content.cv.onePage.skills))
const cv = computed(() => data.value && choice.value && buildCv(tailorCv(data.value.content, choice.value.tools), { ...choice.value, builtOn: todayInParis() }))
/** By how many pixels it goes over its sheet; nothing until it is drawn. */
const overflow = ref<number>()
const isReady = computed(() => overflow.value === 0)

useHead({
  // The language and the author of the PDF are those of the page.
  htmlAttrs: { lang: () => cv.value?.locale ?? 'fr' },
  title: () => choice.value ? cvFileTitle(choice.value) : t('admin.cvs.offer.title'),
  meta: () => cv.value ? [{ name: 'author', content: cv.value.name }] : [],
})

/** Opens the print dialog of the browser. */
function print() {
  window.print()
}

/**
 * Prints the CV once it is drawn, unless it goes over its page.
 * @param result What the sheets measured.
 * @param result.overflow By how many pixels the fullest one overflows.
 */
function start(result: { overflow: number }) {
  const isFirst = overflow.value === undefined
  overflow.value = result.overflow
  if (isFirst && isReady.value) print()
}
</script>

<template>
  <main class="print">
    <div
      class="print__bar"
      lang="fr"
    >
      <AdminButton
        icon="arrow-left"
        :to="{ path: '/admin/cv/offre', query: route.query }"
        :label="t('admin.cvs.offer.printing.back')"
      />
      <AdminButton
        v-if="isReady"
        look="primary"
        icon="printer"
        :label="t('admin.cvs.offer.result.action')"
        @click="print"
      />
      <p v-if="overflow !== undefined">
        {{ t(isReady ? 'admin.cvs.offer.printing.hint' : 'admin.cvs.offer.result.overflow') }}
      </p>
      <AdminFailure
        v-if="state === 'failed'"
        :what="t('admin.cvs.what')"
        @retry="load"
      />
    </div>
    <div
      v-if="cv"
      class="print__page"
    >
      <CvPages
        :document="cv"
        @ready="start"
      />
    </div>
  </main>
</template>

<style lang="scss" scoped src="~/assets/scss/_print-bar.scss"></style>
