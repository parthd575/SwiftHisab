<script setup lang="ts">
import { Armchair as ArmchairIcon, Banknote as BanknoteIcon, BookUser as BookUserIcon, Boxes as BoxesIcon, ChefHat as ChefHatIcon, ClipboardCheck as ClipboardCheckIcon, ReceiptText as ReceiptTextIcon, Truck as TruckIcon, Wrench as WrenchIcon } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { ArrowDownRight, ArrowUpRight, ChevronRight, CircleCheck, ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-vue-next';
import { RouterLink } from 'vue-router';
import { formatRupees } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Chip from '../../shared/ui/Chip.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import ChartCard from '../../shared/charts/ChartCard.vue';
import ColumnChart from '../../shared/charts/ColumnChart.vue';
import HBars from '../../shared/charts/HBars.vue';
import LineChart from '../../shared/charts/LineChart.vue';
import SegBar from '../../shared/charts/SegBar.vue';
import StatTile from '../../shared/charts/StatTile.vue';
import { compactCount, delta } from '../../shared/charts/format.ts';
import { get } from '../../shared/api/client.ts';
import { useOutletQuery } from '../../shared/api/query.ts';
import type { DailyClose, Kot, Outlet, Overview, StockRow, TableRow } from '../../shared/api/types.ts';
import { businessType } from '../../shared/lib/profile.ts';
import { useCustomers } from '../customers/customers.ts';
import { useJobs } from '../garage/garage.ts';
import { t, type Key } from '../../shared/i18n/index.ts';
import { addDays, hourLabel, localDate, shortDate } from '../../shared/lib/dates.ts';
import { role } from '../../shared/lib/session.ts';

type Preset = 'today' | '7' | '30' | '90';
const preset = ref<Preset>((localStorage.getItem('pos.dashRange') as Preset) || '7');
watch(preset, (p) => localStorage.setItem('pos.dashRange', p));
const PRESETS = computed(() => [{ value: 'today' as const, label: t('dash.today') }, { value: '7' as const, label: t('dash.d7') }, { value: '30' as const, label: t('dash.d30') }, { value: '90' as const, label: t('dash.d90') }]);

const outlet = useOutletQuery<Outlet>(() => '', { stale: 60_000 });
const range = computed(() => {
  const tz = outlet.data.value?.timezone; if (!tz) return null;
  const to = localDate(Date.now(), tz), days = preset.value === 'today' ? 1 : Number(preset.value);
  return { from: addDays(to, -(days - 1)), to, days };
});
// One request feeds every tile and chart below, so the numbers always agree. Filter changes keep the old frame (dimmed) instead of flashing a skeleton.
const ov = useOutletQuery<Overview>(() => `/reports/overview?from=${range.value?.from ?? '1970-01-01'}&to=${range.value?.to ?? '1970-01-01'}`, { keep: true, live: 30_000, enabled: () => !!range.value });
// The live strip and the channel split are about a restaurant floor; other business types see what matters to them instead.
const restaurant = businessType() === 'restaurant', kirana = businessType() === 'kirana', garage = businessType() === 'garage';
const jobs = useJobs();
const jobCount = (s: string) => (jobs.data.value ?? []).filter((j) => j.status === s).length;
const tables = useOutletQuery<TableRow[]>(() => '/tables', { live: 8_000, enabled: () => restaurant });
const kots = useOutletQuery<Kot[]>(() => '/kots?status=pending,preparing', { live: 8_000, enabled: () => restaurant });
const khata = useCustomers();
const lowStock = useOutletQuery<StockRow[]>(() => '/stock?low=true', { live: 30_000, enabled: () => kirana });
const toCollect = computed(() => (khata.data.value ?? []).reduce((a, c) => a + Math.max(0, c.balancePaise), 0));
const close = useOutletQuery<DailyClose>(() => '/reports/daily-close', { live: 20_000 });
const chain = useQuery({ queryKey: ['audit-verify'], queryFn: () => get<{ ok: boolean }>('/audit/verify'), enabled: computed(() => role() === 'owner'), staleTime: 60_000 });

const against = computed(() => (preset.value === 'today' ? t('dash.vsYesterday') : t('dash.vsPrev', { n: range.value?.days ?? 7 })));
const rupees = (p: number) => formatRupees(p);
const day = (iso: string) => shortDate(iso).replaceAll(' ', '\u00a0'); // stays on one line in the narrow table

// Trend: daily net for multi-day ranges; for "today" a single point is meaningless, so show sales accumulating through the day.
const trend = computed(() => {
  const o = ov.data.value; if (!o) return null;
  if (o.range.days > 1) return { values: o.daily.map((d) => d.netPaise), labels: o.daily.map((d) => day(d.date)), previous: o.previousDaily.map((d) => d.netPaise), previousLabels: o.previousDaily.map((d) => day(d.date)), name: t('dash.lastDays', { n: o.range.days }), prevName: t('dash.daysBefore', { n: o.range.days }) };
  const last = Math.max(0, ...o.hourly.filter((h) => h.netPaise !== 0).map((h) => h.hour));
  let run = 0; const hrs = o.hourly.slice(0, last + 1);
  return { values: hrs.map((h) => (run += h.netPaise)), labels: hrs.map((h) => hourLabel(h.hour)), previous: undefined, previousLabels: undefined, name: t('dash.sofar'), prevName: '' };
});
const hours = computed(() => {
  const h = ov.data.value?.hourly ?? []; const live = h.filter((x) => x.netPaise !== 0).map((x) => x.hour);
  const from = Math.min(9, ...(live.length ? live : [9])), to = Math.max(21, ...(live.length ? live : [21]));
  return h.slice(from, to + 1);
});
const kd = computed(() => ov.data.value);
const delta1 = computed(() => (kd.value ? delta(kd.value.kpis.netSalesPaise, kd.value.previousKpis.netSalesPaise) : null));
const avgTrend = computed(() => kd.value?.daily.map((d) => (d.bills ? Math.round(d.netPaise / d.bills) : 0)));
const METHOD = { cash: 'var(--s1)', upi: 'var(--s2)', card: 'var(--s3)', other: 'var(--s4)' } as const; // fixed per entity, never by rank
const CHANNEL = { dine_in: 'var(--s1)', takeaway: 'var(--s2)', zomato: 'var(--s3)', swiggy: 'var(--s4)' } as const;
const payParts = computed(() => (kd.value?.payments ?? []).map((p) => ({ key: p.method, label: t(`pay.${p.method}` as Key), value: p.netPaise, color: METHOD[p.method as keyof typeof METHOD] ?? 'var(--s4)' })));
const chanParts = computed(() => (kd.value?.channels ?? []).map((c) => ({ key: c.channel, label: t(`ch.${c.channel}` as Key), value: c.netPaise, color: CHANNEL[c.channel as keyof typeof CHANNEL] ?? 'var(--s4)' })));
const inUse = computed(() => (tables.data.value ?? []).filter((x) => x.status === 'occupied' || x.status === 'bill_printed').length);
const label = (a: string) => t(`ex.${a}` as Key);
// Links to the bills behind a number, over the same dates the dashboard counted. History has the same presets except 90 days.
const historyLink = (status?: string) => {
  const r = range.value; if (!r) return undefined;
  const dates = preset.value === '90' ? { from: r.from, to: r.to } : { range: preset.value };
  return { path: '/history', query: { ...dates, ...(status ? { status } : {}) } };
};
const EXCEPTION_LINKS: Record<string, string> = { 'invoice.credit_note_issued': 'credit_note' };
</script>

<template>
  <main class="page space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div><h1 class="text-2xl font-bold lg:hidden">{{ t('dash.title') }}</h1>
        <p v-if="range" class="text-ink-2">{{ range.days === 1 ? shortDate(range.to) : `${shortDate(range.from)} – ${shortDate(range.to)}` }} · {{ against }}</p></div>
      <div class="w-full sm:w-96"><Segmented v-model="preset" :options="PRESETS" :label="t('dash.title')" /></div>
    </div>

    <!-- live strip: what is happening right now, independent of the date range -->
    <section class="now grid grid-cols-2 gap-3 lg:grid-cols-4" :aria-label="t('dash.live')">
      <div v-if="restaurant" class="card flex items-center justify-between p-3 px-4"><span class="flex items-center gap-2"><span class="dept grid size-9 shrink-0 place-items-center rounded-xl max-sm:hidden" aria-hidden="true"><ArmchairIcon class="size-4" /></span><span class="eyebrow">{{ t('dash.tablesBusy') }}</span></span><span class="num font-display text-2xl font-bold">{{ inUse }}<span class="text-ink-2">/{{ tables.data.value?.length ?? 0 }}</span></span></div>
      <RouterLink v-if="!garage" to="/orders/open" class="card flex items-center justify-between p-3 px-4"><span class="flex items-center gap-2"><span class="dept grid size-9 shrink-0 place-items-center rounded-xl max-sm:hidden" aria-hidden="true"><ReceiptTextIcon class="size-4" /></span><span class="eyebrow">{{ t('today.open') }}</span></span><span class="num font-display text-2xl font-bold">{{ close.data.value?.openOrders ?? '–' }}</span></RouterLink>
      <RouterLink v-if="garage" to="/jobs" class="card flex items-center justify-between p-3 px-4"><span class="flex items-center gap-2"><span class="dept grid size-9 shrink-0 place-items-center rounded-xl max-sm:hidden" aria-hidden="true"><WrenchIcon class="size-4" /></span><span class="eyebrow">{{ t('job.inShop') }}</span></span><span class="num font-display text-2xl font-bold">{{ jobs.data.value?.length ?? '–' }}</span></RouterLink>
      <RouterLink v-if="garage" to="/jobs" class="card flex items-center justify-between p-3 px-4"><span class="flex items-center gap-2"><span class="dept grid size-9 shrink-0 place-items-center rounded-xl max-sm:hidden" aria-hidden="true"><ClipboardCheckIcon class="size-4" /></span><span class="eyebrow">{{ t('job.s.estimate') }}</span></span><span class="num font-display text-2xl font-bold">{{ jobCount('estimate') }}</span></RouterLink>
      <RouterLink v-if="garage" to="/jobs" class="card flex items-center justify-between p-3 px-4"><span class="flex items-center gap-2"><span class="dept grid size-9 shrink-0 place-items-center rounded-xl max-sm:hidden" aria-hidden="true"><TruckIcon class="size-4" /></span><span class="eyebrow">{{ t('job.s.ready') }}</span></span><span class="num font-display text-2xl font-bold">{{ jobCount('ready') }}</span></RouterLink>
      <RouterLink v-if="kirana" to="/customers" class="card flex items-center justify-between p-3 px-4"><span class="flex items-center gap-2"><span class="dept grid size-9 shrink-0 place-items-center rounded-xl max-sm:hidden" aria-hidden="true"><BookUserIcon class="size-4" /></span><span class="eyebrow">{{ t('cust.totalOwed') }}</span></span><span class="num font-display text-2xl font-bold">{{ rupees(toCollect) }}</span></RouterLink>
      <RouterLink v-if="kirana" :to="{ path: '/stock', query: { filter: 'low' } }" class="card flex items-center justify-between p-3 px-4"><span class="flex items-center gap-2"><span class="dept grid size-9 shrink-0 place-items-center rounded-xl max-sm:hidden" aria-hidden="true"><BoxesIcon class="size-4" /></span><span class="eyebrow">{{ t('stock.low') }}</span></span><span class="num font-display text-2xl font-bold">{{ lowStock.data.value?.length ?? '–' }}</span></RouterLink>
      <div v-if="restaurant" class="card flex items-center justify-between p-3 px-4"><span class="flex items-center gap-2"><span class="dept grid size-9 shrink-0 place-items-center rounded-xl max-sm:hidden" aria-hidden="true"><ChefHatIcon class="size-4" /></span><span class="eyebrow">{{ t('dash.kitchen') }}</span></span><span class="num font-display text-2xl font-bold">{{ kots.data.value?.length ?? '–' }}</span></div>
      <div class="card flex items-center justify-between gap-2 p-3 px-4"><span class="flex min-w-0 flex-1 items-center gap-2"><span class="dept grid size-9 shrink-0 place-items-center rounded-xl max-sm:hidden" aria-hidden="true"><BanknoteIcon class="size-4" /></span><span class="eyebrow min-w-0">{{ t('today.cash') }}</span></span>
        <span class="max-w-[60%] shrink-0 text-right"><span class="num block whitespace-nowrap font-display text-2xl font-bold">{{ rupees(close.data.value?.cashExpectedInDrawerPaise ?? 0) }}</span>
          <span v-if="close.data.value?.variancePaise" class="num block text-xs leading-tight text-danger">{{ rupees(Math.abs(close.data.value.variancePaise)) }} {{ t('today.variance').toLowerCase() }}</span></span></div>
    </section>

    <AsyncState :q="ov">
      <template #default="{ data: o }">
        <div v-if="o.kpis.bills === 0 && o.kpis.netSalesPaise === 0 && !o.topItems.length" class="card p-10 text-center"><p class="text-lg font-semibold">{{ t('dash.empty') }}</p><p class="text-ink-2">{{ t('dash.emptyHint') }}</p></div>
        <div v-else class="grid gap-4 transition-opacity lg:grid-cols-12" :class="ov.isFetching.value ? 'opacity-60' : ''">
          <ChartCard class="lg:col-span-8" :title="t('dash.sales')" :table="trend ? { columns: ['', trend.name, ...(trend.previous ? ['', trend.prevName] : [])], rows: trend.labels.map((l, i) => [l, rupees(trend!.values[i]!), ...(trend!.previous ? [trend!.previousLabels[i] ?? '', rupees(trend!.previous[i] ?? 0)] : [])]) } : undefined">
            <div class="mb-4 flex flex-wrap items-end gap-x-4 gap-y-1">
              <p class="num font-display text-5xl font-bold leading-none tracking-tight lg:text-7xl">{{ rupees(o.kpis.netSalesPaise) }}</p>
              <p v-if="delta1" class="mb-1.5 flex items-center gap-1 font-semibold" :class="delta1.dir === 'down' ? 'text-danger' : delta1.dir === 'up' ? 'text-ok' : 'text-ink-2'">
                <component :is="delta1.dir === 'down' ? ArrowDownRight : ArrowUpRight" class="size-5" aria-hidden="true" /><span class="num">{{ delta1.pct === null ? 'new' : `${delta1.pct > 0 ? '+' : ''}${delta1.pct.toFixed(1)}%` }}</span><span class="font-normal text-ink-2">{{ against }}</span>
              </p>
            </div>
            <LineChart v-if="trend" :values="trend.values" :labels="trend.labels" :name="trend.name" :previous="trend.previous" :previous-name="trend.prevName" :previous-labels="trend.previousLabels" :format="rupees" :partial-last="o.range.days > 1" />
          </ChartCard>

          <div class="grid grid-cols-2 gap-4 lg:col-span-4">
            <StatTile :label="t('dash.paidBills')" :to="historyLink('paid')" :value="compactCount(o.kpis.paidBills)" :cur="o.kpis.paidBills" :prev="o.previousKpis.paidBills" :against="against" :trend="o.range.days > 1 ? o.daily.map((d) => d.paidBills) : undefined" />
            <StatTile :label="t('dash.avg')" :value="rupees(o.kpis.avgBillPaise)" :cur="o.kpis.avgBillPaise" :prev="o.previousKpis.avgBillPaise" :against="against" :trend="o.range.days > 1 ? avgTrend : undefined" />
            <StatTile :label="t('dash.discounts')" :value="rupees(o.kpis.discountPaise)" :cur="o.kpis.discountPaise" :prev="o.previousKpis.discountPaise" :against="against" :up-is-good="false" />
            <StatTile :label="t('dash.tax')" :value="rupees(o.kpis.taxPaise)" :cur="o.kpis.taxPaise" :prev="o.previousKpis.taxPaise" :against="against" />
          </div>

          <ChartCard class="lg:col-span-7" :title="t('dash.byHour')" :subtitle="t('dash.byHourSub')" :table="{ columns: ['Hour', t('dash.sales'), t('dash.bills')], rows: hours.map((h) => [hourLabel(h.hour), rupees(h.netPaise), h.bills]) }">
            <ColumnChart :height="236" :values="hours.map((h) => h.netPaise)" :labels="hours.map((h) => hourLabel(h.hour))" :name="t('dash.sales')" :format="rupees" />
          </ChartCard>

          <ChartCard class="lg:col-span-5" :title="t('dash.top')" :subtitle="t('dash.topSub')" :table="{ columns: ['Item', 'Sold', t('dash.sales')], rows: o.topItems.map((i) => [i.name, i.qty, rupees(i.revenuePaise)]) }">
            <HBars :rows="o.topItems.map((i) => ({ label: i.name, value: i.revenuePaise, detail: t('dash.sold', { n: i.qty }) }))" :format="rupees" :name="t('dash.sales')" />
          </ChartCard>

          <ChartCard class="lg:col-span-4" :title="t('dash.payments')" :table="{ columns: ['Method', t('dash.sales')], rows: payParts.map((p) => [p.label, rupees(p.value)]) }"><SegBar :parts="payParts" :format="rupees" /></ChartCard>
          <ChartCard v-if="restaurant" class="lg:col-span-4" :title="t('dash.channels')" :table="{ columns: ['Channel', t('dash.sales')], rows: chanParts.map((p) => [p.label, rupees(p.value)]) }"><SegBar :parts="chanParts" :format="rupees" /></ChartCard>

          <section class="card p-4 lg:col-span-4 lg:p-5">
            <header class="mb-3 flex items-start justify-between gap-2"><h2 class="font-semibold">{{ t('today.exceptions') }}</h2>
              <Chip v-if="chain.data.value" :tone="chain.data.value.ok ? 'ok' : 'danger'" :icon="chain.data.value.ok ? ShieldCheck : ShieldAlert">{{ chain.data.value.ok ? t('dash.audit') : t('dash.auditBad') }}</Chip></header>
            <p v-if="!Object.keys(o.exceptions.counts).length" class="flex items-center gap-2 text-ok"><CircleCheck class="size-5" aria-hidden="true" />{{ t('today.clean') }}</p>
            <ul v-else class="divide-y divide-line">
              <li v-for="(n, a) in o.exceptions.counts" :key="a">
                <component :is="EXCEPTION_LINKS[a] ? RouterLink : 'div'" :to="EXCEPTION_LINKS[a] ? historyLink(EXCEPTION_LINKS[a]) : undefined"
                  class="flex items-center justify-between gap-2 py-2.5 text-sm" :class="EXCEPTION_LINKS[a] && '-mx-2 rounded-ctl px-2 hover:bg-sunk'">
                  <span class="flex items-center gap-2"><TriangleAlert class="size-4 shrink-0 text-accent-strong" aria-hidden="true" />{{ label(a as string) }}</span>
                  <span class="flex items-center gap-2"><span v-if="a === 'order.item_voided'" class="num text-ink-2">{{ rupees(o.exceptions.voidedAfterKotPaise) }}</span><Chip tone="accent" class="num">{{ n }}</Chip><ChevronRight v-if="EXCEPTION_LINKS[a]" class="size-4 text-ink-2" aria-hidden="true" /></span>
                </component>
              </li>
            </ul>
          </section>
        </div>
      </template>
    </AsyncState>
  </main>
</template>
