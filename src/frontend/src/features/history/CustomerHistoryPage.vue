<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, BookUser, CarFront, Phone } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Chip from '../../shared/ui/Chip.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import InvoiceItem from './InvoiceItem.vue';
import JobItem from './JobItem.vue';
import { useCustomerHistory } from './history.ts';
import { dateOnly } from './format.ts';
import { t } from '../../shared/i18n/index.ts';
import { useBackKey } from '../../shared/lib/shortcuts.ts';

/** Everything one customer has bought (and, for a garage, every vehicle and job), with what they owe and have spent. */
const props = defineProps<{ id: string }>();
const router = useRouter();
const q = useCustomerHistory(() => props.id);
const tab = ref<'bills' | 'jobs' | 'vehicles'>('bills');
const tabs = computed(() => [{ value: 'bills' as const, label: t('hist.tab.invoices') }, ...(q.data.value?.vehicles.length ? [{ value: 'jobs' as const, label: t('hist.tab.jobs') }, { value: 'vehicles' as const, label: t('nav.vehicles') }] : [])]);
const back = () => (window.history.length > 1 ? router.back() : void router.push('/customers'));
useBackKey(back, 'sc.g.global');
</script>

<template>
  <main class="page space-y-4">
    <button type="button" class="btn btn-ghost -ml-3 w-fit" @click="back"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('nav.customers') }}</button>
    <AsyncState :icon="BookUser" :q="q" :is-empty="() => false" :empty="t('cust.none')">
      <template #default="{ data: d }">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <h1 class="text-2xl font-bold">{{ d.customer.name }}</h1>
            <a v-if="d.customer.phone" :href="`tel:${d.customer.phone}`" class="num inline-flex items-center gap-1 text-accent-strong underline"><Phone class="size-4" aria-hidden="true" />{{ d.customer.phone }}</a>
          </div>
          <Chip v-if="d.customer.balancePaise > 0" tone="danger">{{ t('cust.owes') }} <Money :paise="d.customer.balancePaise" /></Chip>
        </header>
        <dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('hist.visits') }}</dt><dd class="num text-2xl font-bold">{{ d.stats.visits }}</dd></div>
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('hist.spent') }}</dt><dd class="text-2xl font-bold"><Money :paise="d.stats.spentPaise" /></dd></div>
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('hist.avgBill') }}</dt><dd class="text-2xl font-bold"><Money :paise="d.stats.averagePaise" /></dd></div>
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('hist.lastVisit') }}</dt><dd class="font-semibold">{{ d.stats.lastVisit ? dateOnly(d.stats.lastVisit) : '—' }}</dd></div>
        </dl>
        <Segmented v-if="tabs.length > 1" v-model="tab" :options="tabs" :label="d.customer.name" />
        <template v-if="tab === 'bills'">
          <ul v-if="d.invoices.length" class="grid gap-2 lg:grid-cols-2"><InvoiceItem v-for="r in d.invoices" :key="r.id" :r="r" hide-customer /></ul>
          <p v-else class="card p-6 text-center text-ink-2">{{ t('hist.empty') }}</p>
        </template>
        <ul v-else-if="tab === 'jobs'" class="grid gap-2 lg:grid-cols-2"><JobItem v-for="j in d.jobs" :key="j.id" :j="j" /></ul>
        <ul v-else class="grid gap-2 lg:grid-cols-2">
          <ListRow v-for="v in d.vehicles" :key="v.id" @open="router.push(`/vehicles/${v.id}`)"><CarFront class="size-6 shrink-0 text-ink-2" aria-hidden="true" /><span class="min-w-0 flex-1"><span class="num block text-lg font-bold">{{ v.regNo }}</span><span class="block truncate text-ink-2">{{ [v.make, v.model].filter(Boolean).join(' ') }}</span></span></ListRow>
        </ul>
      </template>
    </AsyncState>
  </main>
</template>
