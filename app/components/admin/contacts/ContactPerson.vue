<script setup lang="ts">
import { CONTACT_BOUNDS } from '#shared/admin/contactRows'
import type { ContactSheet } from '#shared/admin/contactRows'

// Who the person is (Spec 22; mockup V2 board AdminContact): what he reads often, then where the address comes from,
// folded since it is read once, then his notes. “Modifier la personne” is in the menu of the sheet.
defineProps<{ sheet: ContactSheet }>()
const { t } = useAdminDate()
</script>

<template>
  <AdminPanel
    icon="users"
    :title="t('admin.contacts.sheet.person')"
  >
    <dl class="admin-facts">
      <dt>{{ t('admin.contacts.sheet.applications', sheet.applications.length || 1) }}</dt>
      <dd v-if="!sheet.applications.length">
        {{ t('admin.contacts.sheet.noApplication') }}
      </dd>
      <dd
        v-for="application in sheet.applications"
        :key="application.id"
        class="person__application"
      >
        <NuxtLink :to="`/admin/candidatures/${application.id}`">{{ application.jobTitle }}</NuxtLink>
        <AdminChip
          :look="STATUS_LOOKS[application.status]"
          :label="t(`admin.applications.status.${application.status}`)"
        />
      </dd>
      <dt>{{ t('admin.contacts.sheet.email') }}</dt>
      <dd>{{ sheet.email }}</dd>
      <dt>{{ t('admin.contacts.field.language') }}</dt>
      <dd>{{ t(`admin.contacts.language.${sheet.language}`) }}</dd>
    </dl>
    <details class="person__source">
      <summary>{{ t('admin.contacts.sheet.source') }}</summary>
      <p>{{ sheet.source }}</p>
      <p>{{ t('admin.contacts.sheet.sourceNote') }}</p>
    </details>
    <AdminNotes
      :path="`contacts/${sheet.id}`"
      :text="sheet.notes"
      :limit="CONTACT_BOUNDS.notes"
    />
  </AdminPanel>
</template>

<style lang="scss" scoped>
.person__application {
  display: flex;
  flex-wrap: wrap;
  grid-column: 2;
  gap: 0.25rem 0.5rem;
  align-items: center;
}

.person__source {
  margin: 0.75rem 0 0;
  font-size: 0.84375rem;

  summary {
    min-height: 1.5rem;
    color: var(--ui-primary);
    font-weight: 600;
    cursor: pointer;
  }

  p {
    margin: 0.375rem 0 0;
    color: var(--ui-text-muted);
  }
}
</style>
