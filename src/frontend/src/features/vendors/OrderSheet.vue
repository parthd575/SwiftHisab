<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { Plus, Trash2, Wand2 } from 'lucide-vue-next';
import { formatMoney, isDecimalUnit, parseRupees, rupeesText } from '@pos/shared';
import Btn from '../../shared/ui/Btn.vue';
import Field from '../../shared/ui/Field.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import { useResource } from '../../shared/api/resource.ts';
import type { ItemRow } from '../../shared/api/types.ts';
import { allNames, t } from '../../shared/i18n/index.ts';
import { rank } from '../../shared/lib/keys.ts';
import { businessType } from '../../shared/lib/profile.ts';
import type { PoDetail, PoLineInput } from './purchasing.ts';
import type { Vendor } from './vendors.ts';

/** Make (or rework a draft of) an order to a vendor: pick what and how much, at what rate. Save it as a draft or place it. */
const props = defineProps<{ open: boolean; vendors: Vendor[]; vendorId?: string; po?: PoDetail | null; busy?: boolean }>();
const emit = defineEmits<{ close: []; save: [body: { vendorId?: string; expectedOn: string | null; note: string | null; lines: PoLineInput[]; place: boolean }] }>();

const items = useResource<ItemRow>('/items');
const garage = businessType() === 'garage';
// Only things that can be stocked are bought: no labour.
const buyable = computed(() => items.items.value.filter((i) => i.kind !== 'service' && (!garage || i.kind === 'part')));
interface Line { itemId: string; name: string; unit: string; qty: string; cost: string }
const f = reactive({ vendorId: '', expectedOn: '', note: '' });
const lines = ref<Line[]>([]);
const q = ref(''), err = ref('');
watch(() => props.open, (o) => {
  if (!o) return;
  err.value = ''; q.value = '';
  f.vendorId = props.po?.vendorId ?? props.vendorId ?? ''; f.expectedOn = props.po?.expectedOn ?? ''; f.note = props.po?.note ?? '';
  lines.value = (props.po?.lines ?? []).map((l) => ({ itemId: l.itemId, name: l.name, unit: l.unit, qty: String(l.qty), cost: rupeesText(l.unitCostPaise) }));
});

const matches = computed(() => (q.value.trim() ? rank(buyable.value.filter((i) => !lines.value.some((l) => l.itemId === i.id)), q.value, (i) => `${allNames(i)} ${i.barcode ?? ''}`).slice(0, 6) : []));
const low = computed(() => buyable.value.filter((i) => i.trackStock && i.reorderLevel !== null && i.stockQty <= i.reorderLevel && !lines.value.some((l) => l.itemId === i.id)));
const add = (i: ItemRow, qty?: number) => { lines.value.push({ itemId: i.id, name: i.name, unit: i.unit, qty: qty ? String(qty) : '', cost: i.purchasePricePaise != null ? rupeesText(i.purchasePricePaise) : '' }); q.value = ''; };
// Top the shelf back up to three times its warning level.
const addLow = () => { for (const i of low.value) { const want = Math.max(1, (i.reorderLevel ?? 0) * 3 - i.stockQty); add(i, isDecimalUnit(i.unit) ? Math.round(want * 10) / 10 : Math.ceil(want)); } };
const total = computed(() => lines.value.reduce((a, l) => a + Math.round((Number(l.qty) || 0) * (parseRupees(l.cost) ?? 0)), 0));

function submit(place: boolean) {
  err.value = '';
  if (!f.vendorId && !props.po) { err.value = t('po.needVendor'); return; }
  if (!lines.value.length) { err.value = t('po.needLines'); return; }
  const out: PoLineInput[] = [];
  for (const l of lines.value) {
    const qty = Number(l.qty), cost = l.cost.trim() === '' ? 0 : parseRupees(l.cost);
    if (!(qty > 0) || cost === null) { err.value = t('po.badLine', { name: l.name }); return; }
    out.push({ itemId: l.itemId, qty, unitCostPaise: cost });
  }
  emit('save', { ...(props.po ? {} : { vendorId: f.vendorId }), expectedOn: f.expectedOn || null, note: f.note.trim() || null, lines: out, place });
}
</script>

<template>
  <Sheet :open="open" :title="po ? t('po.edit', { n: po.poNo }) : t('po.new')" @close="emit('close')">
    <form class="space-y-4" novalidate @submit.prevent="submit(true)">
      <Field v-if="!po" :label="t('po.vendor')" required v-slot="{ id }">
        <select :id="id" v-model="f.vendorId" class="field"><option value="" disabled>{{ t('po.pickVendor') }}</option><option v-for="v in vendors" :key="v.id" :value="v.id">{{ v.name }}</option></select>
      </Field>
      <p v-else class="font-medium">{{ po.vendorName }}</p>

      <div>
        <label class="label" for="po-add">{{ t('po.addItem') }}</label>
        <input id="po-add" v-model="q" class="field" type="search" :placeholder="t('prod.search')" autocomplete="off" />
        <ul v-if="matches.length" class="mt-1 divide-y divide-line overflow-hidden rounded-ctl border border-line">
          <li v-for="i in matches" :key="i.id"><button type="button" class="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left hover:bg-sunk" @click="add(i)"><span class="truncate">{{ i.name }}</span><Plus class="size-5 shrink-0 text-ink-2" aria-hidden="true" /></button></li>
        </ul>
        <Btn v-if="low.length" class="mt-2" @click="addLow"><Wand2 class="size-5" aria-hidden="true" />{{ t('po.addLow', { n: low.length }) }}</Btn>
      </div>

      <ul v-if="lines.length" class="space-y-2">
        <li v-for="(l, i) in lines" :key="l.itemId" class="grid grid-cols-[1fr_auto] items-end gap-x-2 gap-y-1 rounded-ctl border border-line p-2">
          <p class="break-words font-medium">{{ l.name }}</p>
          <button type="button" class="btn btn-ghost !min-h-9 !px-2" :aria-label="t('common.remove')" @click="lines.splice(i, 1)"><Trash2 class="size-5 text-danger" aria-hidden="true" /></button>
          <div class="col-span-2 grid grid-cols-2 gap-2">
            <label class="block"><span class="label">{{ t('po.qty') }} ({{ l.unit }})</span><input v-model="l.qty" class="field num" inputmode="decimal" autocomplete="off" @focus="($event.target as HTMLInputElement).select()" /></label>
            <label class="block"><span class="label">{{ t('po.rate') }} (₹)</span><input v-model="l.cost" class="field num" inputmode="decimal" autocomplete="off" @focus="($event.target as HTMLInputElement).select()" /></label>
          </div>
        </li>
      </ul>
      <p v-else class="rounded-ctl bg-sunk p-3 text-center text-ink-2">{{ t('po.noLines') }}</p>

      <div class="grid grid-cols-2 gap-3">
        <Field :label="t('po.expected')" v-slot="{ id }"><input :id="id" v-model="f.expectedOn" type="date" class="field" /></Field>
        <div class="self-end text-right"><p class="text-sm text-ink-2">{{ t('po.total') }}</p><p class="num text-2xl font-bold">{{ formatMoney(total) }}</p></div>
      </div>
      <Field :label="t('po.note')" v-slot="{ id }"><input :id="id" v-model="f.note" class="field" maxlength="300" autocomplete="off" /></Field>

      <p v-if="err" class="rounded-ctl bg-danger-soft p-3 text-danger" role="alert">{{ err }}</p>
      <div class="grid gap-2" :class="po && po.status !== 'draft' ? '' : 'grid-cols-2'">
        <Btn v-if="!po || po.status === 'draft'" :loading="busy" @click="submit(false)">{{ t('po.saveDraft') }}</Btn>
        <Btn v-if="!po || po.status === 'draft'" type="submit" variant="primary" :loading="busy">{{ t('po.place') }}</Btn>
      </div>
    </form>
  </Sheet>
</template>
