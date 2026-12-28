<script setup lang="ts">
// A section of the legal notice that explains one subject row by row (Spec 17): the audience measurement, the use of AI.
defineProps<{
  /** The anchor of the section, which is also the group of its texts in the locale files. */
  id: 'audience' | 'ai'
  /** The rows, in order: each has a name and a text beside it (`<row>` and `<row>Text`). */
  rows: readonly string[]
}>()
const { t } = useI18n()
</script>

<template>
  <section :aria-labelledby="id">
    <h2
      :id="id"
      class="legal__heading"
    >
      {{ t(`legal.${id}.title`) }}
    </h2>
    <p>{{ t(`legal.${id}.intro`) }}</p>
    <dl class="legal__rights">
      <div
        v-for="row in rows"
        :key="row"
      >
        <dt>{{ t(`legal.${id}.${row}`) }}</dt>
        <dd>{{ t(`legal.${id}.${row}Text`) }}</dd>
      </div>
    </dl>
  </section>
</template>
