<script setup lang="ts">
import type { ContactList, ContactRow } from '#shared/admin/contactRows'

// The contacts (Spec 22; mockup V2 board AdminContacts), in groups: those whose application waits for him first. A contact
// shows its latest application. The words searched are not in the address, as for the applications.
const { t } = useI18n()
const words = useAdminDate()
const typed = ref('')
const search = useSettled(typed)
const { data, rows, state, load, more } = useAdminList<ContactRow, ContactList>('contacts', () => ({ search: search.value.trim() || undefined }))

const total = computed(() => Object.values(data.value?.counts ?? {}).reduce((sum, count) => sum + count, 0))
/** The first day: nothing to search yet. */
const isFirstDay = computed(() => total.value === 0 && !search.value.trim())
const waiting = computed(() => data.value?.waiting ?? 0)

/** Shows everybody again. */
function showAll() {
  typed.value = search.value = ''
}

const isAdding = ref(false)
defineShortcuts({ n: () => (isAdding.value = true) })

/**
 * Says what is left to do with a contact.
 * @param row The contact.
 * @returns The action, its day, and whether it is late; “Rien pour l’instant” without an application.
 */
function todo(row: ContactRow) {
  return row.status ? nextActionParts({ ...row, status: row.status }, words) : { action: t('admin.applications.noAction'), when: '', isLate: false }
}

// What is left to do comes right after the name, as in the applications.
const columns = computed<AdminColumn[]>(() => [
  { key: 'person', label: t('admin.contacts.column.person'), width: '30%', card: 'title' },
  { key: 'next', label: t('admin.applications.column.next'), width: '26%', card: 'line' },
  { key: 'application', label: t('admin.contacts.column.status'), width: '24%', card: 'aside' },
  { key: 'mail', label: t('admin.contacts.column.mail'), width: '15%', card: 'hidden' },
])
</script>

<template>
  <AdminPage
    :title="t('admin.menu.contacts')"
    :what="t('admin.contacts.what')"
    :state="state"
    @retry="load"
  >
    <template #actions>
      <AdminButton
        look="primary"
        icon="plus"
        :label="t('admin.contacts.new')"
        shortcut="N"
        @click="isAdding = true"
      />
    </template>
    <template
      v-if="data && !isFirstDay"
      #lead
    >
      {{ t('admin.contacts.lead.text') }}
      <b>{{ waiting ? t('admin.contacts.lead.waiting', { count: waiting }, waiting) : t('admin.contacts.lead.none') }}</b>
    </template>
    <AdminToolbar
      v-if="!isFirstDay"
      v-model:search="typed"
      :label="t('admin.contacts.search')"
      :placeholder="t('admin.contacts.searchHint')"
    />
    <AdminEmpty
      v-if="isFirstDay"
      :title="t('admin.contacts.empty.title')"
      :text="t('admin.contacts.empty.text')"
    >
      <AdminButton
        look="primary"
        icon="plus"
        :label="t('admin.contacts.empty.action')"
        @click="isAdding = true"
      />
    </AdminEmpty>
    <AdminEmpty
      v-else-if="!rows.length"
      search
      :title="t('admin.contacts.none.title')"
      :text="t('admin.applications.none.search', { search: search.trim() })"
    >
      <AdminButton
        :label="t('admin.applications.none.all')"
        @click="showAll"
      />
    </AdminEmpty>
    <template v-else>
      <AdminTable
        :label="t('admin.menu.contacts')"
        :columns="columns"
        :rows="rows"
        :to="row => `/admin/contacts/${row.id}`"
        :open-label="row => t('admin.contacts.open', { name: `${row.firstName} ${row.lastName}` })"
        :group-of="row => contactUrgency(row, words.daysAhead)"
        :group-label="group => t(`admin.contacts.group.${group}`)"
      >
        <template #person="{ row }">
          <b>{{ row.firstName }} {{ row.lastName }}</b><small>{{ [row.role, row.company].filter(Boolean).join(', ') }}</small>
        </template>
        <template #next="{ row }">
          <span :class="{ contacts__late: todo(row).isLate }">{{ todo(row).action }}</span>
          <small v-if="todo(row).when">{{ todo(row).when }}</small>
        </template>
        <template #application="{ row }">
          <template v-if="row.status">
            <span class="contacts__job">{{ row.jobTitle }}</span>
            <small>
              <AdminChip
                :look="STATUS_LOOKS[row.status]"
                :label="t(`admin.applications.status.${row.status}`)"
              />
            </small>
          </template>
          <template v-else>
            {{ t('admin.contacts.noApplication') }}
          </template>
        </template>
        <template #mail="{ row }">
          <template v-if="row.lastMail && row.lastMailAt">
            {{ words.dayMonth(row.lastMailAt) }}<small>{{ t(`admin.contacts.mail.${row.lastMail}`) }}</small>
          </template>
          <template v-else>
            {{ t('admin.contacts.noMail') }}
          </template>
        </template>
      </AdminTable>
      <AdminPager
        :text="t('admin.contacts.shown', { shown: rows.length, total }, rows.length)"
        :next-label="t('admin.contacts.next')"
        :has-next="!!data?.next"
        :more="more"
      />
    </template>
    <ContactNew
      v-model:open="isAdding"
      @added="load"
    />
  </AdminPage>
</template>

<style lang="scss" scoped>
.contacts__late {
  color: var(--admin-warning);
  font-weight: 600;
}
</style>
