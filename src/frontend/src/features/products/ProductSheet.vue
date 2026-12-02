<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { Camera } from 'lucide-vue-next';
import { parseRupees, rupeesText, UNITS, type Unit } from '@pos/shared';
import BarcodeScanner from '../../shared/ui/BarcodeScanner.vue';
import { findByBarcode } from '../../shared/lib/barcode.ts';
import { useMedia } from '../../shared/lib/media.ts';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import Btn from '../../shared/ui/Btn.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Switch from '../../shared/ui/Switch.vue';
import NamesFields from '../manage/NamesFields.vue';
import { t } from '../../shared/i18n/index.ts';
import { businessType } from '../../shared/lib/profile.ts';
import type { Category, ItemRow } from '../../shared/api/types.ts';

/** Add or edit a product. Same sheet shape as the restaurant's ItemSheet; the fields are the ones a shop counter needs. */
const props = defineProps<{ open: boolean; item: ItemRow | null; categories: Category[]; others?: ItemRow[]; defaultGst?: number; defaultCategory?: string; busy?: boolean }>();
const emit = defineEmits<{ close: []; save: [body: Record<string, unknown>, openingQty: number]; remove: [] }>();

// A garage sells labour (services) and parts; a shop sells products. Same sheet, fewer fields for services.
const garage = businessType() === 'garage';
const always = businessType() === 'kirana';   // a kirana store always tracks stock before it sells
const f = reactive({ kind: (garage ? 'service' : 'product') as 'product' | 'service' | 'part', name: '', names: {} as Record<string, string>, price: '', mrp: '', unit: 'pc' as Unit, categoryId: '', gstRateBps: 500, hsn: '9999', barcode: '', track: false, opening: '', reorder: '', cost: '' });
const errors = ref<Record<string, string>>({});
const handheld = useMedia('(pointer: coarse), (max-width: 1023px)'), scanning = ref(false);
// Two products with one barcode would make the till add whichever comes first, so say whose it is before saving.
const takenBy = computed(() => (f.barcode.trim() ? findByBarcode((props.others ?? []).filter((i) => i.id !== props.item?.id), f.barcode.trim()) : undefined));
const taken = computed(() => (takenBy.value ? t('prod.barcodeTaken', { name: takenBy.value.name }) : ''));
function scanned(code: string) { f.barcode = code.slice(0, 40); delete errors.value.barcode; scanning.value = false; }
watch(() => props.open, (o) => {
  if (!o) return;
  const i = props.item;
  Object.assign(f, {
    kind: i ? (i.kind === 'dish' ? 'product' : i.kind) : garage ? 'service' : 'product', name: i?.name ?? '', names: { ...i?.names }, price: i ? rupeesText(i.basePricePaise) : '', mrp: i?.mrpPaise != null ? rupeesText(i.mrpPaise) : '', unit: i?.unit ?? 'pc',
    categoryId: i?.categoryId ?? (i ? '' : props.defaultCategory ?? ''), gstRateBps: i?.gstRateBps ?? (garage ? 1800 : props.defaultGst ?? 500), hsn: i?.hsnSac ?? (garage ? '9987' : '9999'), barcode: i?.barcode ?? '', track: always || (i?.trackStock ?? false),
    opening: '', reorder: i?.reorderLevel != null ? String(i.reorderLevel) : '', cost: i?.purchasePricePaise != null ? rupeesText(i.purchasePricePaise) : '',
  });
  errors.value = {};
  scanning.value = false;
});
// Choosing part or service sets the usual HSN for a new item (still editable).
watch(() => f.kind, (k) => { if (!props.item && garage) { f.hsn = k === 'service' ? '9987' : '8708'; if (k === 'service') f.track = false; } });
const GST = [0, 5, 12, 18, 28].map((p) => ({ value: p * 100, label: `${p}%` }));

function submit() {
  const price = parseRupees(f.price), mrp = f.mrp ? parseRupees(f.mrp) : null, cost = f.cost ? parseRupees(f.cost) : null;
  const e: Record<string, string> = {};
  if (!f.name.trim()) e.name = t('err.required');
  if (price === null) e.price = t('err.required');
  if (f.mrp && mrp === null) e.mrp = t('err.validation_failed');
  if (!/^[0-9]{4,8}$/.test(f.hsn)) e.hsn = t('err.validation_failed');
  if (f.barcode && f.barcode.trim().length < 4) e.barcode = t('err.validation_failed');
  if (takenBy.value && f.barcode.trim() !== (props.item?.barcode ?? '')) e.barcode = taken.value;
  errors.value = e;
  if (Object.keys(e).length) return;
  emit('save', {
    name: f.name.trim(), names: f.names, kind: f.kind, unit: f.unit, basePricePaise: price, mrpPaise: mrp, categoryId: f.categoryId || null, gstRateBps: f.gstRateBps, hsnSac: f.hsn,
    barcode: f.barcode.trim() || null, trackStock: f.kind !== 'service' && (always || f.track), reorderLevel: f.kind !== 'service' && (always || f.track) && f.reorder ? Number(f.reorder) : null, purchasePricePaise: cost, stationId: null, vegType: 'veg',
  }, f.kind !== 'service' && (always || f.track) && !props.item ? Number(f.opening) || 0 : 0);
}
</script>

<template>
  <FormSheet :open="open" :title="item ? t(garage ? 'svc.edit' : 'prod.edit') : t(garage ? 'svc.new' : 'prod.new')" :busy="busy" :remove-label="item ? t('common.remove') : undefined" @close="emit('close')" @submit="submit" @remove="emit('remove')">
    <Field v-if="garage" :label="t('svc.kind')"><Segmented v-model="f.kind" :options="[{ value: 'service', label: t('svc.service') }, { value: 'part', label: t('svc.part') }]" :label="t('svc.kind')" /></Field>
    <Field :label="t('common.name')" required :error="errors.name" v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="120" autocomplete="off" /></Field>
    <NamesFields v-model="f.names" :source="f.name" />
    <Field v-if="f.kind !== 'service'" :label="t('prod.barcode')" :error="taken || errors.barcode" :hint="t(handheld ? 'prod.barcodeHintCamera' : 'prod.barcodeHint')" v-slot="{ id }">
      <div class="flex gap-2">
        <input :id="id" v-model="f.barcode" class="field num min-w-0 flex-1" inputmode="numeric" maxlength="40" autocomplete="off" @input="delete errors.barcode" />
        <Btn v-if="handheld" class="shrink-0 !px-3" :aria-label="t('scan.open')" :title="t('scan.open')" @click="scanning = true"><Camera class="size-6" aria-hidden="true" /></Btn>
      </div>
    </Field>
    <div class="grid grid-cols-2 gap-3">
      <Field :label="`${t('prod.price')} (₹)`" required :error="errors.price" v-slot="{ id }"><input :id="id" v-model="f.price" class="field num" inputmode="decimal" autocomplete="off" /></Field>
      <Field :label="t('prod.unit')" v-slot="{ id }"><select :id="id" v-model="f.unit" class="field"><option v-for="u in UNITS" :key="u" :value="u">{{ u }}</option></select></Field>
      <Field v-if="f.kind !== 'service'" :label="`${t('prod.mrp')} (₹)`" :error="errors.mrp" v-slot="{ id }"><input :id="id" v-model="f.mrp" class="field num" inputmode="decimal" autocomplete="off" /></Field>
      <Field :label="t('mg.category')" v-slot="{ id }"><select :id="id" v-model="f.categoryId" class="field"><option value="">{{ t('mg.noCategory') }}</option><option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option></select></Field>
    </div>
    <Field :label="t('mg.gst')"><Segmented v-model="f.gstRateBps" :options="GST" :label="t('mg.gst')" /></Field>
    <Field :label="t('prod.hsn')" required :error="errors.hsn" :hint="t('prod.hsnHint')" v-slot="{ id }"><input :id="id" v-model="f.hsn" class="field num" inputmode="numeric" maxlength="8" autocomplete="off" /></Field>
    <Switch v-if="f.kind !== 'service' && !always" v-model="f.track"><span class="block font-medium">{{ t('prod.track') }}</span><span class="block text-sm font-normal text-ink-2">{{ t('prod.trackHint') }}</span></Switch>
    <p v-if="always && f.kind !== 'service'" class="-mb-1 text-sm text-ink-2">{{ t('prod.alwaysTracked') }}</p>
    <template v-if="f.kind !== 'service' && (always || f.track)">
      <div class="grid grid-cols-2 gap-3">
        <Field v-if="!item" :label="`${t('prod.opening')} (${f.unit})`" v-slot="{ id }"><input :id="id" v-model="f.opening" class="field num" inputmode="decimal" autocomplete="off" /></Field>
        <Field :label="`${t('prod.reorder')} (${f.unit})`" v-slot="{ id }"><input :id="id" v-model="f.reorder" class="field num" inputmode="decimal" autocomplete="off" /></Field>
        <Field :label="`${t('prod.cost')} (₹)`" v-slot="{ id }"><input :id="id" v-model="f.cost" class="field num" inputmode="decimal" autocomplete="off" /></Field>
      </div>
    </template>
  </FormSheet>
  <BarcodeScanner :open="open && scanning" @close="scanning = false" @code="scanned" />
</template>
