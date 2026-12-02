<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CalendarDays, CarFront, CircleDot, History as HistoryIcon, Loader2, Receipt, SlidersHorizontal, X } from 'lucide-vue-next';
import { parseRupees } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Field from '../../shared/ui/Field.vue';
import Money from '../../shared/ui/Money.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import SegmentedSelect from '../../shared/ui/SegmentedSelect.vue';
import InvoiceItem from './InvoiceItem.vue';
import JobItem from './JobItem.vue';
import { BILL_STATUS, historyFilters, INVOICE_STATUS, useInvoiceHistory, useJobHistory, type InvoiceStatus } from './history.ts';
import { useDateRange } from '../../shared/lib/dateRange.ts';
import { businessType } from '../../shared/lib/profile.ts';
import { methodLabel } from './format.ts';
import { t } from '../../shared/i18n/index.ts';

/**
 * Every bill (and, for a garage, every job) the business has done, with filters. Opening a row shows it read-only.
 * Filters live at module level so coming back from a bill puts you exactly where you were.
 */
const route = useRoute(), router = useRouter();
const garage = businessType() === 'garage';
const tab = computed({ get: () => (garage && route.query.tab === 'jobs' ? 'jobs' : 'invoices'), set: (v) => void router.replace({ query: v === 'jobs' ? { tab: 'jobs' } : {} }) });
const { preset, custom, range, PRESETS } = useDateRange('pos.histRange', '30');

const f = historyFilters;
const showMore = ref(false);

const invoiceFilters = () => ({
  from: range.value?.from, to: range.value?.to, q: f.q.trim() || undefined, status: f.status || undefined, method: f.method || undefined,
  type: f.credit ? 'all' : undefined, minPaise: parseRupees(f.min) ?? undefined, maxPaise: parseRupees(f.max) ?? undefined,
});
const jobFilters = () => ({
  from: range.value?.from, to: range.value?.to, q: f.q.trim() || undefined,
  status: f.stage === 'open' ? 'received,inspecting,estimate,approved,in_progress,ready' : f.stage || undefined, bill: f.bill || undefined,
});
const inv = useInvoiceHistory(invoiceFilters);
const jobs = useJobHistory(jobFilters, () => garage);
const active = computed(() => (tab.value === 'jobs' ? jobs : inv));

const STATUSES = computed(() => [{ value: '', label: t('hist.s.all') }, ...(['paid', 'partial', 'unpaid', 'credited', 'credit_note'] as InvoiceStatus[]).map((s) => ({ value: s, label: t(INVOICE_STATUS[s].label) }))]);
const STAGES = computed(() => [{ value: '', label: t('hist.s.all') }, { value: 'open', label: t('hist.stage.open') }, { value: 'delivered', label: t('job.s.delivered') }, { value: 'cancelled', label: t('job.s.cancelled') }]);
const BILLS = computed(() => [{ value: '', label: t('hist.s.all') }, ...(['not_billed', 'unpaid', 'partial', 'paid'] as const).map((s) => ({ value: s, label: t(BILL_STATUS[s].label) }))]);
const METHODS = ['cash', 'upi', 'card', 'other', 'credit'] as const;
const filtered = computed(() => !!(f.q || f.status || f.method || f.credit || f.min || f.max || f.stage || f.bill));
const clear = () => Object.assign(f, { q: '', status: '', method: '', credit: false, min: '', max: '', stage: '', bill: '' });
// Opened from a dashboard number (/history?range=7&status=credit_note, or from/to): show exactly those bills, then tidy the address.
watch(() => route.query, (q) => {
  const named = typeof q.range === 'string' && PRESETS.value.some((p) => p.value === q.range);
  const dated = typeof q.from === 'string' && typeof q.to === 'string';
  if (!named && !dated) return;
  clear();
  if (typeof q.status === 'string' && q.status in INVOICE_STATUS) f.status = q.status;
  if (named) preset.value = q.range as typeof preset.value;
  else { custom.value = { from: q.from as string, to: q.to as string }; preset.value = 'custom'; }
  void router.replace({ query: {} });
}, { immediate: true });
const moreCount = computed(() => (tab.value === 'jobs' ? [f.bill] : [f.method, f.min, f.max, f.credit]).filter(Boolean).length);

</script>

<template>
  <main class="page space-y-4">
    <h1 class="sr-only">{{ t('hist.title') }}</h1>
    <Segmented v-if="garage" v-model="tab" :options="[{ value: 'invoices', label: t('hist.tab.invoices') }, { value: 'jobs', label: t('hist.tab.jobs') }]" :label="t('hist.title')" />

    <div class="flex flex-wrap items-end gap-3">
      <input v-model="f.q" class="field min-w-0 flex-1 basis-60" type="search" :placeholder="t(tab === 'jobs' ? 'hist.search.jobs' : 'hist.search.invoices')" :aria-label="t('common.search')" autocomplete="off" />
      <SegmentedSelect v-model="preset" class="w-full lg:w-[46rem]" :options="PRESETS" :label="t('rep.period')" :icon="CalendarDays" />
    </div>
    <div v-if="preset === 'custom'" class="flex flex-wrap gap-3">
      <label class="block"><span class="label">{{ t('rep.from') }}</span><input v-model="custom.from" type="date" class="field" /></label>
      <label class="block"><span class="label">{{ t('rep.to') }}</span><input v-model="custom.to" type="date" class="field" /></label>
    </div>

    <div class="flex items-center gap-2">
      <SegmentedSelect v-if="tab === 'invoices'" v-model="f.status" class="min-w-0 flex-1" :options="STATUSES" :label="t('hist.status')" :icon="CircleDot" neutral="" />
      <SegmentedSelect v-else v-model="f.stage" class="min-w-0 flex-1" :options="STAGES" :label="t('hist.stage')" :icon="CircleDot" neutral="" />
      <Btn class="relative shrink-0 !px-3" :aria-expanded="showMore" :aria-label="t('hist.more')" :title="t('hist.more')" @click="showMore = !showMore"><SlidersHorizontal class="size-5" aria-hidden="true" /><span v-if="moreCount" class="num absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-bold text-accent-ink">{{ moreCount }}</span></Btn>
      <Btn v-if="filtered" variant="ghost" class="shrink-0 !px-3" :aria-label="t('hist.clear')" :title="t('hist.clear')" @click="clear"><X class="size-5" aria-hidden="true" /></Btn>
    </div>
    <div v-if="showMore" class="card grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
      <template v-if="tab === 'invoices'">
        <Field :label="t('pay.method')" v-slot="{ id }"><select :id="id" v-model="f.method" class="field"><option value="">{{ t('hist.s.all') }}</option><option v-for="m in METHODS" :key="m" :value="m">{{ methodLabel(m) }}</option></select></Field>
        <Field :label="t('hist.min')" v-slot="{ id }"><input :id="id" v-model="f.min" class="field num" inputmode="decimal" autocomplete="off" /></Field>
        <Field :label="t('hist.max')" v-slot="{ id }"><input :id="id" v-model="f.max" class="field num" inputmode="decimal" autocomplete="off" /></Field>
        <label class="flex min-h-12 items-center gap-3 self-end"><input v-model="f.credit" type="checkbox" class="size-5 accent-[var(--accent)]" /><span>{{ t('hist.showCredit') }}</span></label>
      </template>
      <div v-else class="sm:col-span-2 lg:col-span-4"><span class="label hidden sm:block" aria-hidden="true">{{ t('hist.bill') }}</span><SegmentedSelect v-model="f.bill" :options="BILLS" :label="t('hist.bill')" :icon="Receipt" neutral="" /></div>
    </div>

    <p v-if="active.summary.value" class="text-sm text-ink-2" role="status">
      <template v-if="tab === 'invoices' && inv.summary.value">{{ t('hist.summary.invoices', { n: inv.summary.value.bills }) }} · <Money :paise="inv.summary.value.totalPaise" class="font-semibold text-ink" /></template>
      <template v-else-if="jobs.summary.value">{{ t('hist.summary.jobs', { n: jobs.summary.value.jobs }) }} · <Money :paise="jobs.summary.value.totalPaise" class="font-semibold text-ink" /></template>
    </p>
    <p v-else-if="!range" class="text-sm text-ink-2">{{ t('rep.pickDates') }}</p>

    <AsyncState v-if="tab === 'invoices'" :icon="Receipt" :q="inv.q" :is-empty="() => inv.rows.value.length === 0" :empty="t('hist.empty')">
      <template #empty><Btn v-if="filtered" class="mt-3" @click="clear">{{ t('hist.clear') }}</Btn></template>
      <ul class="grid gap-2 lg:grid-cols-2"><InvoiceItem v-for="r in inv.rows.value" :key="r.id" :r="r" /></ul>
    </AsyncState>

    <AsyncState v-else :icon="CarFront" :q="jobs.q" :is-empty="() => jobs.rows.value.length === 0" :empty="t('hist.emptyJobs')">
      <template #empty><Btn v-if="filtered" class="mt-3" @click="clear">{{ t('hist.clear') }}</Btn></template>
      <ul class="grid gap-2 lg:grid-cols-2"><JobItem v-for="j in jobs.rows.value" :key="j.id" :j="j" /></ul>
    </AsyncState>

    <div v-if="active.q.hasNextPage.value" class="flex justify-center">
      <Btn :disabled="active.q.isFetchingNextPage.value" @click="active.q.fetchNextPage()"><Loader2 v-if="active.q.isFetchingNextPage.value" class="size-5 animate-spin" aria-hidden="true" /><HistoryIcon v-else class="size-5" aria-hidden="true" />{{ t('hist.loadMore') }}</Btn>
    </div>
    <p v-else-if="active.rows.value.length > 8" class="text-center text-sm text-ink-2">{{ t('hist.end') }}</p>
  </main>
</template>
