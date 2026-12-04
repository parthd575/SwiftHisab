<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { computeInvoice, DEFAULT_SETTINGS, type PrintSettings } from '@pos/shared';
import { Printer } from 'lucide-vue-next';
import FormCard from '../../shared/ui/FormCard.vue';
import Field from '../../shared/ui/Field.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Switch from '../../shared/ui/Switch.vue';
import Btn from '../../shared/ui/Btn.vue';
import Receipt from '../../shared/print/Receipt.vue';
import KotSlip from '../../shared/print/KotSlip.vue';
import { runPrint } from '../../shared/print/print.ts';
import { END_MAX, fitMargins, sideMax } from '../../shared/print/slip.ts';
import type { InvoiceFull, Kot } from '../../shared/api/types.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { t } from '../../shared/i18n/index.ts';
import { useOutletPatch } from './useOutletPatch.ts';

const { outlet, settings } = useOutletRecord();
const save = useOutletPatch();
const f = reactive<PrintSettings>({ ...DEFAULT_SETTINGS.print });
watch(settings, (s) => Object.assign(f, s.print), { immediate: true });

// Preview uses the real tax engine on a sample order, so totals and breakup look exactly like a live bill.
const lines = [{ id: '1', name: 'Paneer Tikka', qty: 2, unitPricePaise: 26000, gstRateBps: 500, hsnSac: '9963' }, { id: '2', name: 'Cold Coffee (Large)', qty: 1, unitPricePaise: 20000, gstRateBps: 500, hsnSac: '9963' }];
const sample = computed<InvoiceFull>(() => {
  const c = computeInvoice({ lines, pricesIncludeTax: false, taxMode: 'regular', roundOff: outlet.value?.roundOff ?? true });
  return { id: 'sample', number: 'A2627-000123', documentType: 'tax_invoice', issuedAt: new Date().toISOString(), grossPaise: c.grossPaise, discountPaise: 0, serviceChargePaise: 0, cgstPaise: c.cgstPaise, sgstPaise: c.sgstPaise,
    roundOffPaise: c.roundOffPaise, totalPaise: c.totalPaise, customer: {}, seller: { name: outlet.value?.name ?? 'Your Cafe', address: outlet.value?.address, phone: outlet.value?.phone, gstin: outlet.value?.gstin ?? '24ABCDE1234F1Z5', fssaiNumber: outlet.value?.fssaiNumber ?? '12345678901234' },
    lines: c.lines.map((l) => ({ name: l.name, qty: l.qty, unitPricePaise: l.unitPricePaise, grossPaise: l.grossPaise, hsnSac: l.hsnSac, gstRateBps: l.gstRateBps, modifiers: l.id === '1' ? [{ name: 'Jain' }] : [] })),
    taxBreakup: { slabs: c.slabs } };
});
const sampleKot: Kot = { id: 's', kotNumber: 12, status: 'pending', stationId: null, orderId: 'o', createdAt: new Date().toISOString(), tableName: 'T4', channel: 'dine_in',
  items: [{ id: 'a', name: 'Paneer Tikka', qty: 2, modifiers: [{ id: 'm', groupId: 'g', group: 'Dietary', kind: 'dietary', name: 'Jain', priceDeltaPaise: 0 }], note: 'less oil', vegType: 'veg', course: 1 }] };
const brand = computed(() => ({ name: outlet.value?.name ?? '', logo: outlet.value?.logo ?? null, phone: outlet.value?.phone ?? null, address: outlet.value?.address ?? null }));

const tidyMargins = () => Object.assign(f, fitMargins(f));
watch(() => f.paperMm, tidyMargins); // narrow paper allows less at the sides
const submit = () => save.mutate({ settings: { print: { ...f } } });
const testBill = () => runPrint({ kind: 'bill', invoice: sample.value, outlet: brand.value, tableName: 'T4', copy: 1, watermark: null, print: { ...f } }, f.paperMm);
const testKot = () => runPrint({ kind: 'kot', kots: [sampleKot], tableName: 'T4', print: { ...f } }, f.paperMm);
const PAPER = [{ value: 58 as const, label: '58 mm' }, { value: 80 as const, label: '80 mm' }];
const COPIES = [{ value: 1 as const, label: '1' }, { value: 2 as const, label: '2' }, { value: 3 as const, label: '3' }];
const KOT = [{ value: 'normal' as const, label: t('set.normal') }, { value: 'large' as const, label: t('set.large') }];
const MARGINS = computed(() => [
  { key: 'marginTop' as const, label: t('set.top'), max: END_MAX }, { key: 'marginBottom' as const, label: t('set.bottom'), max: END_MAX },
  { key: 'marginLeft' as const, label: t('set.left'), max: sideMax(f.paperMm) }, { key: 'marginRight' as const, label: t('set.right'), max: sideMax(f.paperMm) },
]);
</script>

<template>
  <div class="grid items-start gap-6 xl:grid-cols-[1fr_22rem]">
    <FormCard :title="t('set.print')" :hint="t('set.printHint')" :busy="save.isPending.value" @submit="submit">
      <Field :label="t('set.paper')"><Segmented v-model="f.paperMm" :options="PAPER" :label="t('set.paper')" /></Field>
      <fieldset>
        <legend class="label">{{ t('set.margins') }}</legend>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field v-for="m in MARGINS" :key="m.key" :label="m.label" v-slot="{ id }"><input :id="id" v-model.number="f[m.key]" type="number" inputmode="numeric" min="0" :max="m.max" class="field num" @change="tidyMargins" /></Field>
        </div>
        <p class="mt-1 text-sm text-ink-2">{{ t('set.marginsHint') }}</p>
      </fieldset>
      <div class="divide-y divide-line">
        <Switch v-model="f.showLogo">{{ t('set.showLogo') }}</Switch><Switch v-model="f.showPhone">{{ t('set.showPhone') }}</Switch><Switch v-model="f.showGstin">{{ t('set.showGstin') }}</Switch>
        <Switch v-model="f.showFssai">{{ t('set.showFssai') }}</Switch><Switch v-model="f.showHsn">{{ t('set.showHsn') }}</Switch><Switch v-model="f.showTaxBreakup">{{ t('set.showTax') }}</Switch>
      </div>
      <Field :label="t('set.header')" v-slot="{ id }"><input :id="id" v-model="f.header" class="field" maxlength="120" /></Field>
      <Field :label="t('set.footer')" v-slot="{ id }"><input :id="id" v-model="f.footer" class="field" maxlength="160" /></Field>
      <Field :label="t('set.copies')"><Segmented v-model="f.copies" :options="COPIES" :label="t('set.copies')" /></Field>
      <Field :label="t('set.kotFont')"><Segmented v-model="f.kotFont" :options="KOT" :label="t('set.kotFont')" /></Field>
      <div class="divide-y divide-line"><Switch v-model="f.autoPrintBill">{{ t('set.autoBill') }}</Switch><Switch v-model="f.autoPrintKot">{{ t('set.autoKot') }}</Switch></div>
      <p class="text-sm text-ink-2">{{ t('set.printNote') }}</p>
    </FormCard>

    <aside class="card space-y-3 p-4 xl:sticky xl:top-20">
      <h3 class="font-semibold">{{ t('set.preview') }}</h3>
      <div class="overflow-x-auto rounded-ctl bg-sunk p-3"><div class="mx-auto w-fit rounded bg-white shadow"><Receipt :invoice="sample" :outlet="brand" :print="f" table-name="T4" /></div></div>
      <div class="overflow-x-auto rounded-ctl bg-sunk p-3"><div class="mx-auto w-fit rounded bg-white shadow"><KotSlip :kot="sampleKot" table-name="T4" :print="f" /></div></div>
      <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-1"><Btn @click="testBill"><Printer class="size-5" aria-hidden="true" />{{ t('set.testBill') }}</Btn><Btn @click="testKot"><Printer class="size-5" aria-hidden="true" />{{ t('set.testKot') }}</Btn></div>
    </aside>
  </div>
</template>
