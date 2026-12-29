<script setup lang="ts">
import '~/assets/scss/admin.scss'
import type { HealthReport, ServiceHealth } from '#shared/monitoring'
import messages from '~~/i18n/locales/admin.fr.json'

// The state of the services, for Arthur (Spec 21, “Monitoring”). Outside the private area, because it must still open when
// the database, so the sign-in, does not. The secret stays in the memory of the page: no cookie, no storage.
definePageMeta({ i18n: { locales: ['fr'] } })
const { t, n, d, mergeLocaleMessage } = useI18n()
mergeLocaleMessage('fr', messages)
useHead({ title: () => t('admin.monitoring.title') })

/** The icon of each state. */
const ICONS = { ok: 'check', failed: 'triangle-alert', off: 'minus' } as const

const secret = ref('')
const report = shallowRef<HealthReport>()
const refusal = ref<'refused' | 'failed'>()
const isPending = ref(false)
const failures = computed(() => report.value?.services.filter(({ state }) => state === 'failed').length ?? 0)

/** Asks for the state of the services; a refused secret closes the screen again. */
async function check() {
  isPending.value = true
  refusal.value = undefined
  try {
    // A failed service answers 503, with its report all the same.
    const { status, _data } = await $fetch.raw<HealthReport>('/api/monitoring?database=true', { headers: { authorization: `Bearer ${secret.value.trim()}` }, ignoreResponseError: true, retry: false })
    if (_data?.services) report.value = _data
    else refusal.value = status === 401 ? 'refused' : 'failed'
    if (refusal.value === 'refused') report.value = undefined
  }
  catch {
    refusal.value = 'failed'
  }
  isPending.value = false
}

/**
 * Says how a service answered.
 * @param health Its state.
 * @returns The line under its name.
 */
function detail(health: ServiceHealth): string {
  return t(`admin.monitoring.details.${health.state}`, { time: n(health.milliseconds ?? 0), reason: health.reason })
}
</script>

<template>
  <div class="admin">
    <AdminHarbour>
      <h1 class="admin-title monitoring__title">
        {{ t('admin.monitoring.title') }}
      </h1>
      <!-- Always there, so that a screen reader says each new result. -->
      <p
        class="monitoring__summary"
        :class="report && `monitoring__summary--${failures ? 'failed' : 'ok'}`"
        role="status"
      >
        {{ report ? t('admin.monitoring.summary', failures) : t('admin.monitoring.text') }}
      </p>
      <AdminMessage
        v-if="refusal"
        :text="t(`admin.monitoring.${refusal}`)"
      />
      <template v-if="report">
        <ul class="monitoring__rows">
          <AdminRow
            v-for="health in report.services"
            :key="health.service"
            :title="t(`admin.monitoring.services.${health.service}`)"
            :text="detail(health)"
          >
            <span
              class="monitoring__state"
              :class="`monitoring__state--${health.state}`"
            >
              <AdminIcon :name="ICONS[health.state]" />
              {{ t(`admin.monitoring.states.${health.state}`) }}
            </span>
          </AdminRow>
        </ul>
        <AdminButton
          look="primary"
          wide
          icon="refresh-cw"
          :pending="isPending"
          :label="t('admin.monitoring.again')"
          @click="check"
        />
        <p class="monitoring__hint">
          {{ t('admin.monitoring.checkedAt', { time: d(new Date(report.checkedAt), { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }) }}
        </p>
      </template>
      <form
        v-else
        method="post"
        @submit.prevent="check"
      >
        <!-- Never shown: the password manager needs a name to keep the secret apart from the password of the area. -->
        <input
          class="sr-only"
          type="text"
          name="username"
          autocomplete="username"
          tabindex="-1"
          aria-hidden="true"
          readonly
          value="monitoring"
        >
        <AdminField
          v-model="secret"
          type="password"
          name="password"
          autocomplete="current-password"
          required
          :label="t('admin.monitoring.secret')"
        />
        <AdminButton
          type="submit"
          look="primary"
          wide
          icon="lock"
          :pending="isPending"
          :label="t('admin.monitoring.open')"
        />
        <p class="monitoring__hint">
          {{ t('admin.monitoring.hint') }}
        </p>
      </form>
    </AdminHarbour>
  </div>
</template>

<style lang="scss" scoped>
.monitoring__title {
  margin-bottom: 0.625rem;
  font-size: 2rem;
}

.admin .monitoring__summary {
  margin-bottom: 1.125rem;

  &--ok,
  &--failed {
    font-weight: 600;
  }

  &--ok {
    color: var(--admin-success);
  }

  &--failed {
    color: var(--admin-danger);
  }
}

.monitoring__rows {
  margin: 0 0 1.125rem;
  padding: 0;
  list-style: none;
}

.monitoring__state {
  display: inline-flex;
  gap: 0.375rem;
  align-items: center;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  font-weight: 600;

  &--ok {
    color: var(--admin-success);
  }

  &--failed {
    color: var(--admin-danger);
  }
}

.admin .monitoring__hint {
  margin-top: 0.875rem;
  color: var(--ui-text-muted);
  font-size: 0.78125rem;
}
</style>
