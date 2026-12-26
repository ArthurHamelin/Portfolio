<script setup lang="ts">
import { CONTACT_BOUNDS } from '#shared/admin/contactRows'
import { LANGUAGES } from '#shared/admin/vocabulary'

// “Nouveau contact” (Spec 22, “Adding”): a dialog, as for an application. Who the person is and where the address comes
// from are asked at once, since the first e-mail prints both; the role and the language are folded.
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ added: [] }>()
const { t } = useI18n()
const { request } = useAdminArea()
const { show } = useAdminToast()

/**
 * Empties the fields.
 * @returns The value of each field.
 */
const emptyValues = () => ({ name: '', email: '', company: '', source: '', role: '', language: 'fr' as string })
const form = ref(emptyValues())
const failure = ref('')
watch(open, (isOpen) => {
  if (isOpen) form.value = emptyValues()
})

/** Creates the contact, then says it at the bottom of the list. */
async function add() {
  const { name, role, ...others } = form.value
  try {
    await request('contacts', { method: 'POST', body: { ...splitName(name), ...others, role: role || null } })
  }
  catch (error) {
    failure.value = contactFailure(error, t) ?? t('admin.contacts.adding.failure')
    throw error
  }
  show({ text: t('admin.contacts.added', { name: name.trim() }) })
  emit('added')
}
</script>

<template>
  <AdminConfirm
    v-model:open="open"
    icon="plus"
    :title="t('admin.contacts.new')"
    :action="t('admin.contacts.adding.action')"
    :failure="failure"
    :run="add"
  >
    <p class="new__intro">
      {{ t('admin.contacts.adding.intro') }}
    </p>
    <AdminField
      v-model="form.name"
      required
      autocomplete="off"
      :pattern="FULL_NAME"
      :title="t('admin.contacts.field.nameHelp')"
      :label="t('admin.contacts.field.name')"
      :limit="CONTACT_BOUNDS.name"
    />
    <AdminField
      v-model="form.email"
      required
      type="email"
      autocomplete="off"
      :label="t('admin.contacts.field.email')"
      :limit="CONTACT_BOUNDS.email"
    />
    <AdminField
      v-model="form.company"
      required
      autocomplete="off"
      :label="t('admin.contacts.field.company')"
      :limit="CONTACT_BOUNDS.company"
    />
    <AdminField
      v-model="form.source"
      required
      autocomplete="off"
      :label="t('admin.contacts.adding.source')"
      :hint="t('admin.contacts.adding.sourceHint')"
      :limit="CONTACT_BOUNDS.source"
    />
    <details class="new__more">
      <summary>
        <AdminIcon name="chevron-down" />
        <span>{{ t('admin.applications.adding.more') }}</span>
        <small>{{ t('admin.contacts.adding.moreWhat') }}</small>
      </summary>
      <div class="new__details">
        <AdminField
          v-model="form.role"
          optional
          autocomplete="off"
          :label="t('admin.contacts.field.role')"
          :limit="CONTACT_BOUNDS.role"
        />
        <AdminField
          v-slot="{ id }"
          group
          optional
          :label="t('admin.contacts.field.language')"
        >
          <div
            :id="id"
            class="new__choices"
            role="group"
            :aria-label="t('admin.contacts.field.language')"
          >
            <button
              v-for="language in LANGUAGES"
              :key="language"
              type="button"
              class="new__choice"
              :aria-pressed="form.language === language"
              @click="form.language = language"
            >
              {{ t(`admin.contacts.language.${language}`) }}
            </button>
          </div>
        </AdminField>
      </div>
    </details>
  </AdminConfirm>
</template>

<style lang="scss" scoped src="../applications/ApplicationNew.scss" />
