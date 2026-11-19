<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import FormCard from '../../shared/ui/FormCard.vue';
import Field from '../../shared/ui/Field.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Switch from '../../shared/ui/Switch.vue';
import Btn from '../../shared/ui/Btn.vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath } from '../../shared/api/query.ts';
import { useResource } from '../../shared/api/resource.ts';
import type { Category, Outlet } from '../../shared/api/types.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { t } from '../../shared/i18n/index.ts';
import { role } from '../../shared/lib/session.ts';
import { toast } from '../../shared/lib/toast.ts';
import { changed } from '../manage/diff.ts';
import { useOutletPatch } from './useOutletPatch.ts';

// The same patterns the server enforces, so mistakes are caught next to the field.
const RULES = { gstin: /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/, fssaiNumber: /^[0-9]{14}$/, invoicePrefix: /^[A-Z0-9]{1,3}$/ } as const;
const GST = [0, 2.5, 5, 12, 18, 28].map((p) => ({ value: Math.round(p * 100), label: `${p}%` }));
const { outlet } = useOutletRecord();
const save = useOutletPatch();
const isOwner = computed(() => role() === 'owner');
const f = reactive({ gstin: '', fssaiNumber: '', invoicePrefix: 'A', taxMode: 'regular' as Outlet['taxMode'], defaultGstBps: 500, pricesIncludeTax: false, roundOff: true, serviceChargeEnabled: false, scPct: '10' });
const errors = ref<Record<string, string>>({});
watch(outlet, (o) => {
  if (o) Object.assign(f, { gstin: o.gstin ?? '', fssaiNumber: o.fssaiNumber ?? '', invoicePrefix: o.invoicePrefix, taxMode: o.taxMode, defaultGstBps: o.defaultGstBps, pricesIncludeTax: o.pricesIncludeTax,
    roundOff: o.roundOff, serviceChargeEnabled: o.serviceChargeEnabled, scPct: String((o.serviceChargeBps || 1000) / 100) });
}, { immediate: true });

function submit() {
  const e: Record<string, string> = {};
  for (const k of Object.keys(RULES) as (keyof typeof RULES)[]) if (f[k] && !RULES[k].test(f[k].toUpperCase())) e[k] = t('err.validation_failed');
  const pct = parseFloat(f.scPct);
  if (f.serviceChargeEnabled && !(pct >= 0 && pct <= 20)) e.scPct = t('err.validation_failed');
  errors.value = e;
  if (Object.keys(e).length) return;
  const body = changed({ gstin: f.gstin.trim().toUpperCase(), fssaiNumber: f.fssaiNumber.trim(), invoicePrefix: f.invoicePrefix.trim().toUpperCase(), taxMode: f.taxMode, defaultGstBps: f.defaultGstBps,
    pricesIncludeTax: f.pricesIncludeTax, roundOff: f.roundOff, serviceChargeEnabled: f.serviceChargeEnabled, serviceChargeBps: Math.round(pct * 100) }, outlet.value as unknown as Record<string, unknown>);
  if (!f.serviceChargeEnabled) delete body.serviceChargeBps;
  if (Object.keys(body).length) save.mutate(body);
}

// Bulk change of existing items' GST rate (owner-only on the server, audited). Two-tap confirm instead of a modal.
const cats = useResource<Category>('/categories');
const target = ref('');
const bulkRate = ref(500);
const confirming = ref(false);
const bulk = useAction((_: void, key) => api<{ updated: number }>('POST', outletPath('/items/bulk-gst'), { key, body: { gstRateBps: bulkRate.value, ...(target.value ? { categoryId: target.value } : {}) } }),
  { invalidate: () => [outletKey('items'), outletKey('menu')], onSuccess: (r) => { toast(t('set.updated', { n: r.updated })); confirming.value = false; } });
const MODES = [{ value: 'regular' as const, label: t('mg.regular') }, { value: 'composition' as const, label: t('mg.composition') }];
</script>

<template>
  <div class="space-y-6">
    <FormCard :title="t('set.tax')" :hint="t('set.taxHint')" :busy="save.isPending.value" @submit="submit">
      <p v-if="!isOwner" class="rounded-ctl bg-info-soft p-3 text-info">{{ t('mg.ownerOnly') }}</p>
      <fieldset :disabled="!isOwner" class="space-y-4 disabled:opacity-60">
        <div class="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field :label="t('mg.gstin')" :error="errors.gstin" v-slot="{ id }"><input :id="id" v-model="f.gstin" class="field" autocapitalize="characters" maxlength="15" autocomplete="off" /></Field>
          <Field :label="t('mg.prefix')" :error="errors.invoicePrefix" v-slot="{ id }"><input :id="id" v-model="f.invoicePrefix" class="field" autocapitalize="characters" maxlength="3" autocomplete="off" /></Field>
        </div>
        <p class="-mt-2 text-sm text-ink-2">{{ t('mg.prefixHint') }}</p>
        <Field :label="t('mg.fssai')" :error="errors.fssaiNumber" :hint="t('mg.fssaiHint')" v-slot="{ id }"><input :id="id" v-model="f.fssaiNumber" class="field num" inputmode="numeric" maxlength="14" autocomplete="off" /></Field>
        <Field :label="t('mg.taxMode')" :hint="f.taxMode === 'composition' ? t('mg.compositionHint') : undefined"><Segmented v-model="f.taxMode" :options="MODES" :label="t('mg.taxMode')" /></Field>
        <Field :label="t('set.defaultGst')"><Segmented v-model="f.defaultGstBps" :options="GST" :label="t('set.defaultGst')" /></Field>
        <Switch v-model="f.pricesIncludeTax">{{ t('mg.inclusive') }}</Switch>
        <div><Switch v-model="f.roundOff">{{ t('set.roundOff') }}</Switch><p class="text-sm text-ink-2">{{ t('set.roundOffHint') }}</p></div>
        <div>
          <Switch v-model="f.serviceChargeEnabled">{{ t('mg.sc') }}</Switch><p class="text-sm text-ink-2">{{ t('mg.scHint') }}</p>
          <Field v-if="f.serviceChargeEnabled" class="mt-2 max-w-40" :label="t('mg.scPct')" :error="errors.scPct" v-slot="{ id }"><input :id="id" v-model="f.scPct" class="field num" inputmode="decimal" /></Field>
        </div>
      </fieldset>
    </FormCard>

    <FormCard v-if="isOwner" :title="t('set.bulkGst')" :hint="t('set.bulkHint')" no-save @submit="confirming ? bulk.mutate() : (confirming = true)">
      <div class="grid gap-4 sm:grid-cols-2">
        <Field :label="t('set.applyTo')" v-slot="{ id }"><select :id="id" v-model="target" class="field" @change="confirming = false"><option value="">{{ t('set.allItems') }}</option><option v-for="c in cats.items.value" :key="c.id" :value="c.id">{{ c.name }}</option></select></Field>
        <Field :label="t('mg.gst')"><Segmented v-model="bulkRate" :options="GST" :label="t('mg.gst')" @update:model-value="confirming = false" /></Field>
      </div>
      <Btn type="submit" :variant="confirming ? 'danger' : 'secondary'" :loading="bulk.isPending.value">{{ confirming ? t('set.applyConfirm') : t('set.apply') }}</Btn>
    </FormCard>
  </div>
</template>
