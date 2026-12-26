<script setup lang="ts">
import type { ContactExport, ContactSheet } from '#shared/admin/contactRows'

// Everything about one person (Specs 21 and 22; mockup V2 boards AdminContact and AdminContactMobile): what comes next
// with them first, then the exchanges, then who they are. What is rare or destroys is behind “Autres actions”.
const { id } = defineProps<{ id: string }>()
const words = useAdminDate()
const { t, day } = words
const { request } = useAdminArea()
const { data: sheet, state, isUnknown, load } = useAdminData<ContactSheet>(() => `contacts/${encodeURIComponent(id)}`)
const name = computed(() => sheet.value ? `${sheet.value.firstName} ${sheet.value.lastName}` : '')
const latest = computed(() => sheet.value?.applications[0])
// An e-mail belongs to an application: somebody met without one has none to write from.
const composer = computed(() => latest.value && composerPath(latest.value.id, id))
const { hasOpeningFailed, openLetter } = useLetterOpening(() => latest.value)
defineShortcuts({ e: () => void (composer.value && navigateTo(composer.value)), l: () => void openLetter() })
const lines = computed(() => sheet.value ? historyLines(sheet.value, words) : [])
const next = computed(() => sheet.value && contactNext(sheet.value, new Date(), words))
/** Who they are, under their name. */
const position = computed(() => sheet.value ? [sheet.value.role, sheet.value.company].filter(Boolean).join(', ') : '')

const others = computed(() => [
  { name: 'edit' as const, label: t('admin.contacts.sheet.edit'), icon: 'pen-line' },
  ...(latest.value ? [{ name: 'letter' as const, label: t('admin.contacts.sheet.letter'), icon: 'file-text' }] : []),
  { name: 'export' as const, label: t('admin.contacts.sheet.export'), icon: 'download' },
  { name: 'remove' as const, label: t('admin.contacts.sheet.remove'), icon: 'trash-2', isDanger: true },
])

/**
 * Starts an action of the menu.
 * @param name The action chosen.
 */
function open(name: 'edit' | 'letter' | 'export' | 'remove') {
  if (name === 'edit') isEditing.value = true
  else if (name === 'remove') isRemoving.value = true
  else void (name === 'letter' ? openLetter() : exportAll())
}

const isEditing = ref(false)
const isRemoving = ref(false)
const hasExportFailed = ref(false)

/** Downloads everything kept on the person, after a check of the passkey. */
async function exportAll() {
  hasExportFailed.value = false
  try {
    downloadJson(exportName(sheet.value!), await request<ContactExport>(`contacts/${id}/export`))
  }
  catch (error) {
    hasExportFailed.value = !(error instanceof PasskeyDismissed)
  }
}

/** Deletes the person, then goes back to the book. */
async function remove() {
  await request(`contacts/${id}`, { method: 'DELETE' })
  await navigateTo('/admin/contacts')
}
</script>

<template>
  <AdminUnknown v-if="isUnknown" />
  <AdminPage
    v-else
    is-sheet
    :title="name || t('admin.contacts.sheet.title')"
    :what="t('admin.contacts.sheet.what')"
    :state="state"
    @retry="load"
  >
    <template
      v-if="sheet"
      #actions
    >
      <AdminButton
        v-if="composer"
        icon="mail"
        shortcut="E"
        :to="composer"
        :label="t('admin.write')"
      />
      <AdminMore
        :label="t('admin.contacts.sheet.more')"
        :items="others"
        @choose="open"
      />
    </template>
    <template #lead>
      <NuxtLink to="/admin/contacts">{{ t('admin.menu.contacts') }}</NuxtLink>
      <template v-if="sheet">
        / <b>{{ position }}</b>
      </template>
    </template>
    <template #skeleton>
      <div class="admin-columns">
        <AdminSkeleton
          v-for="panel in 2"
          :key="panel"
          :rows="5"
          :toolbar="false"
        />
      </div>
    </template>
    <template v-if="sheet">
      <AdminMessage
        v-if="hasOpeningFailed"
        :text="t('admin.letters.choosing.failure')"
      />
      <AdminMessage
        v-if="hasExportFailed"
        :text="t('admin.contacts.sheet.exportFailed')"
      />
      <AdminFirst
        v-if="next"
        class="contact__next"
        :title="next.title"
        :label="t('admin.contacts.todo.label')"
        :calm="next.isCalm"
      >
        <span :class="{ first__late: next.isLate }">{{ next.why }}</span>
        <template #actions>
          <!-- Every action of this card is done on another screen: a link, which opens in a tab as any other. -->
          <AdminButton
            :look="next.isCalm ? 'outline' : 'primary'"
            :icon="next.action.icon"
            :to="next.action.to"
            :label="next.action.label"
          />
        </template>
      </AdminFirst>
      <div class="admin-columns">
        <AdminTrail
          icon="mail"
          :title="t('admin.contacts.sheet.history')"
          :end="t('admin.contacts.sheet.retention', { day: day(sheet.deletedOn) })"
          :lines="lines"
        />
        <ContactPerson :sheet="sheet" />
      </div>
      <ContactEdit
        v-model:open="isEditing"
        :sheet="sheet"
        @saved="load"
      />
      <AdminConfirm
        v-model:open="isRemoving"
        icon="trash-2"
        :title="t('admin.contacts.removing.title', { name })"
        :action="t('admin.contacts.removing.action')"
        :failure="t('admin.contacts.removing.failure')"
        :run="remove"
      >
        <p>{{ t('admin.contacts.removing.text') }}</p>
      </AdminConfirm>
    </template>
  </AdminPage>
</template>

<style lang="scss" scoped>
.contact__next {
  margin-bottom: 1rem;
}
</style>
