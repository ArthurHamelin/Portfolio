<script setup lang="ts">
import type { LetterRow } from '#shared/admin/letterRows'

// “Je l’ai envoyée”, from the list (Spec 26): the site sends no letter, so he says the day he did. The editor asks the
// same of the letter it shows.
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ letter: LetterRow }>()
const emit = defineEmits<{ marked: [] }>()
const { t } = useI18n()
const { request } = useAdminArea()
const { show } = useAdminToast()
const sentOn = ref(dayField())
watch(open, (isOpen) => {
  if (isOpen) sentOn.value = dayField()
})

/** Notes the day he sent the letter, then says it at the bottom of the list. */
async function markSent() {
  await request(`letters/${props.letter.id}/sent`, { method: 'POST', body: { sentAt: momentOf(sentOn.value) } })
  show({ text: t('admin.letters.sending.done', { company: props.letter.company }) })
  emit('marked')
}
</script>

<template>
  <AdminConfirm
    v-model:open="open"
    icon="check"
    :title="t('admin.letters.sending.title')"
    :action="t('admin.letters.sending.action')"
    :failure="t('admin.letters.sending.failure')"
    :run="markSent"
  >
    <p class="sent__text">
      {{ t('admin.letters.sending.text') }}
    </p>
    <AdminField
      v-model="sentOn"
      type="date"
      required
      :max="dayField()"
      :label="t('admin.letters.sending.day')"
    />
  </AdminConfirm>
</template>

<style lang="scss" scoped>
.admin .sent__text {
  margin: 0 0 0.875rem;
}
</style>
