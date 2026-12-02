<script setup lang="ts">
import { computed } from 'vue';
import FormCard from '../../shared/ui/FormCard.vue';
import Chip from '../../shared/ui/Chip.vue';
import AsyncState from '../../shared/ui/AsyncState.vue';
import SupportContact from '../../shared/ui/SupportContact.vue';
import { needsAttention, subView, useSubscription } from './subscription.ts';
import { lang, t, type Key } from '../../shared/i18n/index.ts';

const sub = useSubscription();
const locale = computed(() => (lang.value === 'en' ? 'en-IN' : `${lang.value}-IN`));
// The server sends calendar dates (YYYY-MM-DD); they are only formatted here, never compared with the device clock.
const date = (ymd: string) => { const [y, m, d] = ymd.split('-').map(Number) as [number, number, number]; return new Date(y, m - 1, d).toLocaleDateString(locale.value, { day: 'numeric', month: 'long', year: 'numeric' }); };
</script>

<template>
  <FormCard :title="t('sub.title')" :hint="t('sub.hint')" no-save>
    <AsyncState :q="sub">
      <template #default="{ data }">
        <div class="flex flex-wrap items-center justify-between gap-4 rounded-card bg-sunk p-4">
          <div>
            <p class="text-sm text-ink-2">{{ t('sub.plan') }}</p>
            <p class="text-2xl font-bold">{{ t(`sub.plan.${data.plan}` as Key) }}</p>
            <Chip :tone="subView(data).tone" :icon="subView(data).icon" class="mt-2">{{ t(subView(data).status) }}</Chip>
          </div>
          <div v-if="data.status !== 'expired'" class="text-right">
            <p class="text-5xl font-bold leading-none" :class="subView(data).tone === 'danger' ? 'text-danger' : ''">{{ data.status === 'grace' ? data.graceDaysLeft : data.daysLeft }}</p>
            <p class="mt-1 text-sm text-ink-2">{{ data.status === 'grace' ? t('sub.graceUnit') : t('sub.daysUnit') }}</p>
          </div>
        </div>
        <dl class="divide-y divide-line">
          <div class="flex items-center justify-between gap-3 py-3"><dt class="text-ink-2">{{ t('sub.status') }}</dt><dd class="font-medium">{{ subView(data).text }}</dd></div>
          <div class="flex items-center justify-between gap-3 py-3"><dt class="text-ink-2">{{ t(`sub.ends.${data.status}` as Key) }}</dt><dd class="font-medium">{{ date(data.endsOn) }}</dd></div>
          <div v-if="data.status === 'grace'" class="flex items-center justify-between gap-3 py-3"><dt class="text-ink-2">{{ t('sub.readOnlyFrom') }}</dt><dd class="font-medium">{{ date(data.graceEndsOn) }}</dd></div>
          <div v-if="data.accountEmail" class="flex items-center justify-between gap-3 py-3"><dt class="shrink-0 text-ink-2">{{ t('sub.email') }}</dt><dd class="min-w-0 truncate font-medium" :title="data.accountEmail">{{ data.accountEmail }}</dd></div>
        </dl>
        <div class="space-y-2 rounded-card p-4" :class="needsAttention(data) ? 'bg-accent-soft' : 'bg-sunk'">
          <p class="font-medium">{{ data.status === 'expired' ? t('sub.expired.owner') : t('sub.contact') }}</p>
          <SupportContact />
        </div>
      </template>
    </AsyncState>
  </FormCard>
</template>
