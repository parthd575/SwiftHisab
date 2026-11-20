<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Download, FileSpreadsheet, Printer } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import { cell, downloadCsv, reportTitle, tr, useReport } from './reports.ts';
import { printReport } from '../../shared/print/print.ts';
import { addDays, localDate, shortDate } from '../../shared/lib/dates.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t } from '../../shared/i18n/index.ts';
import { useBackKey, useShortcuts } from '../../shared/lib/shortcuts.ts';
import Kbd from '../../shared/ui/Kbd.vue';

const props = defineProps<{ key2: string }>();
const router = useRouter();
const { outlet } = useOutletRecord();
type Preset = 'today' | 'yesterday' | '7' | '30' | 'month' | 'last' | 'custom';
const preset = ref<Preset>((localStorage.getItem('pos.repRange') as Preset) || '7');
watch(preset, (p) => localStorage.setItem('pos.repRange', p));
const custom = ref({ from: '', to: '' });
const PRESETS = computed(() => (['today', 'yesterday', '7', '30', 'month', 'last', 'custom'] as Preset[]).map((p) => ({ value: p, label: t(`rep.r.${p}` as never) })));

// Dates are worked out in the outlet's own time zone, never the device's.
const range = computed(() => {
  const tz = outlet.value?.timezone; if (!tz) return null;
  const today = localDate(Date.now(), tz), first = `${today.slice(0, 8)}01`;
  switch (preset.value) {
    case 'today': return { from: today, to: today };
    case 'yesterday': return { from: addDays(today, -1), to: addDays(today, -1) };
    case '7': return { from: addDays(today, -6), to: today };
    case '30': return { from: addDays(today, -29), to: today };
    case 'month': return { from: first, to: today };
    case 'last': { const end = addDays(first, -1); return { from: `${end.slice(0, 8)}01`, to: end }; }
    default: return custom.value.from && custom.value.to && custom.value.from <= custom.value.to ? { ...custom.value } : null;
  }
});
const daysParam = ref<number | undefined>();
const key = computed(() => props.key2);
const q = useReport(() => key.value, () => range.value, () => daysParam.value);
watch(() => q.data.value?.param, (p) => { if (p && daysParam.value === undefined) daysParam.value = p.default; }, { immediate: true });
watch(key, () => { daysParam.value = undefined; });

const saving = ref(false);
async function csv() {
  if (!range.value) return;
  saving.value = true;
  try { await downloadCsv(key.value, range.value, daysParam.value); } catch { toast(t('err.generic'), 'error'); } finally { saving.value = false; }
}
// What is printed is the table on screen, as text, so paper and screen always agree.
function print() {
  const d = q.data.value, r = range.value; if (!d || !r) return;
  const right = (k: string) => k !== 'text' && k !== 'date';
  const cols = d.columns;
  printReport({
    title: reportTitle(key.value), outlet: outlet.value?.name ?? '',
    period: d.asOf ? t('rep.asOf') : r.from === r.to ? shortDate(r.from) : `${shortDate(r.from)} – ${shortDate(r.to)}`,
    generated: new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    columns: cols.map((c) => ({ label: tr('rep.c', c.key), right: right(c.kind) })),
    rows: d.rows.map((row) => cols.map((c) => cell(d.key, c, row[c.key]))),
    totals: Object.keys(d.totals).length ? cols.map((c, i) => (i === 0 && !(c.key in d.totals) ? t('rep.total') : c.key in d.totals ? cell(d.key, c, d.totals[c.key]) : '')) : null,
  }).catch(() => toast(t('err.generic'), 'error'));
}
useShortcuts([{ keys: 'alt+p', label: 'sc.printReport', group: 'sc.g.global', run: print, when: () => !!q.data.value?.rows.length }]);
useBackKey(() => router.push('/reports'), 'sc.g.global');
const numeric = (k: string) => k !== 'text' && k !== 'date';
</script>

<template>
  <main class="page space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <button type="button" class="btn btn-ghost -ml-3 mb-1 w-fit" @click="router.push('/reports')"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('rep.back') }}</button>
        <h1 class="text-2xl font-bold">{{ reportTitle(key) }}</h1>
        <p class="text-ink-2">{{ tr('rep.d', key) }}</p>
      </div>
      <div class="flex gap-2">
        <Btn :disabled="!q.data.value || !q.data.value.rows.length" @click="print"><Printer class="size-5" aria-hidden="true" />{{ t('rep.print') }}<Kbd keys="alt+p" /></Btn>
        <Btn :loading="saving" :disabled="!q.data.value || !q.data.value.rows.length" @click="csv"><Download class="size-5" aria-hidden="true" />{{ t('rep.csv') }}</Btn>
      </div>
    </div>

    <div class="flex flex-wrap items-end gap-3">
      <div v-if="!q.data.value?.asOf" class="w-full overflow-x-auto lg:w-[46rem]"><Segmented v-model="preset" :options="PRESETS" :label="t('rep.title')" /></div>
      <p v-else class="rounded-ctl bg-sunk px-3 py-2 text-ink-2">{{ t('rep.asOf') }}</p>
      <template v-if="!q.data.value?.asOf && preset === 'custom'">
        <label class="block"><span class="label">{{ t('rep.from') }}</span><input v-model="custom.from" type="date" class="field" /></label>
        <label class="block"><span class="label">{{ t('rep.to') }}</span><input v-model="custom.to" type="date" class="field" /></label>
      </template>
      <label v-if="q.data.value?.param" class="block"><span class="label">{{ tr('rep.p', key) }}</span><input v-model.number="daysParam" type="number" min="1" :max="q.data.value.param.max" class="field num w-32" /></label>
    </div>
    <p v-if="range && !q.data.value?.asOf" class="text-sm text-ink-2">{{ shortDate(range.from) }}<template v-if="range.from !== range.to"> – {{ shortDate(range.to) }}</template></p>
    <p v-else-if="!range && preset === 'custom'" class="text-sm text-ink-2">{{ t('rep.pickDates') }}</p>

    <AsyncState v-if="range || q.data.value" :icon="FileSpreadsheet" :q="q" :is-empty="(d) => d.rows.length === 0" :empty="t('rep.empty')">
      <template #default="{ data }">
        <div class="card max-h-[70dvh] overflow-auto">
          <table class="w-full min-w-max text-left">
            <thead class="sticky top-0 z-10 border-b border-line bg-sunk text-sm text-ink-2">
              <tr><th v-for="c in data.columns" :key="c.key" scope="col" class="whitespace-nowrap px-3 py-2.5 font-medium" :class="numeric(c.kind) ? 'text-right' : ''">{{ tr('rep.c', c.key) }}</th></tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="(r, i) in data.rows" :key="i" class="odd:bg-sunk/40 hover:bg-sunk">
                <td v-for="c in data.columns" :key="c.key" class="whitespace-nowrap px-3 py-2.5" :class="[numeric(c.kind) ? 'num text-right' : '', c.kind === 'money' && Number(r[c.key]) < 0 ? 'text-danger' : ['profit', 'margin'].includes(c.key) && Number(r[c.key]) > 0 ? 'font-medium text-ok' : '']">{{ cell(data.key, c, r[c.key]) }}</td>
              </tr>
            </tbody>
            <tfoot v-if="Object.keys(data.totals).length" class="border-t-2 border-line bg-sunk font-semibold">
              <tr>
                <td v-for="(c, i) in data.columns" :key="c.key" class="whitespace-nowrap px-3 py-2.5" :class="numeric(c.kind) ? 'num text-right' : ''">{{ i === 0 && !(c.key in data.totals) ? t('rep.total') : c.key in data.totals ? cell(data.key, c, data.totals[c.key]) : '' }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </template>
    </AsyncState>
  </main>
</template>
