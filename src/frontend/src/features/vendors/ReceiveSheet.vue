<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { formatMoney, parseRupees, rupeesText } from '@pos/shared';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import { t } from '../../shared/i18n/index.ts';
import type { PoDetail } from './purchasing.ts';

/** Goods arrived against an order: how much of each line, at what rate, and the vendor's bill for them. Stock goes up when you save. */
const props = defineProps<{ open: boolean; po: PoDetail | null; busy?: boolean }>();
const emit = defineEmits<{ close: []; save: [body: object] }>();
interface L { poLineId: string; name: string; unit: string; qty: string; cost: string; remaining: number }
const lines = ref<L[]>([]);
const f = reactive({ billNo: '', billDate: '', amount: '', note: '' });
const err = ref(''), amountTouched = ref(false);
watch(() => props.open, (o) => {
  if (!o || !props.po) return;
  err.value = ''; amountTouched.value = false; Object.assign(f, { billNo: '', billDate: '', amount: '', note: '' });
  lines.value = props.po.lines.filter((l) => l.remainingQty > 0).map((l) => ({ poLineId: l.id, name: l.name, unit: l.unit, qty: String(l.remainingQty), cost: rupeesText(l.unitCostPaise), remaining: l.remainingQty }));
});
const value = computed(() => lines.value.reduce((a, l) => a + Math.round((Number(l.qty) || 0) * (parseRupees(l.cost) ?? 0)), 0));
// The bill follows the lines until the person types the vendor's actual total (which includes their GST).
watch(value, (v) => { if (!amountTouched.value) f.amount = v ? rupeesText(v) : ''; }, { immediate: true });

function submit() {
  err.value = '';
  const out: { poLineId: string; qty: number; unitCostPaise: number }[] = [];
  for (const l of lines.value) {
    if (l.qty.trim() === '' || Number(l.qty) === 0) continue;
    const qty = Number(l.qty), cost = parseRupees(l.cost);
    if (!(qty > 0) || cost === null) { err.value = t('po.badLine', { name: l.name }); return; }
    out.push({ poLineId: l.poLineId, qty, unitCostPaise: cost });
  }
  if (!out.length) { err.value = t('po.needReceive'); return; }
  const amount = parseRupees(f.amount);
  if (amount === null) { err.value = t('po.badAmount'); return; }
  emit('save', { poId: props.po!.id, billNo: f.billNo.trim() || undefined, billDate: f.billDate || undefined, billAmountPaise: amount, note: f.note.trim() || undefined, lines: out });
}
</script>

<template>
  <FormSheet :open="open" :title="t('po.receiveTitle', { n: po?.poNo ?? 0 })" :busy="busy" :submit-label="t('po.receive')" @close="emit('close')" @submit="submit">
    <p class="text-sm text-ink-2">{{ t('po.receiveHint') }}</p>
    <ul class="space-y-2">
      <li v-for="l in lines" :key="l.poLineId" class="rounded-ctl border border-line p-2">
        <p class="font-medium">{{ l.name }} <span class="text-sm font-normal text-ink-2">· {{ t('po.left', { n: l.remaining, unit: l.unit }) }}</span></p>
        <div class="mt-1 grid grid-cols-2 gap-2">
          <label class="block"><span class="label">{{ t('po.gotQty') }} ({{ l.unit }})</span><input v-model="l.qty" class="field num" inputmode="decimal" autocomplete="off" @focus="($event.target as HTMLInputElement).select()" /></label>
          <label class="block"><span class="label">{{ t('po.rate') }} (₹)</span><input v-model="l.cost" class="field num" inputmode="decimal" autocomplete="off" @focus="($event.target as HTMLInputElement).select()" /></label>
        </div>
      </li>
    </ul>
    <div class="grid grid-cols-2 gap-3">
      <Field :label="t('po.billNo')" v-slot="{ id }"><input :id="id" v-model="f.billNo" class="field" maxlength="40" autocomplete="off" /></Field>
      <Field :label="t('po.billDate')" v-slot="{ id }"><input :id="id" v-model="f.billDate" type="date" class="field" /></Field>
    </div>
    <Field :label="`${t('po.billAmount')} (₹)`" required :hint="`${t('po.linesValue')}: ${formatMoney(value)}`" v-slot="{ id }"><input :id="id" v-model="f.amount" class="field num text-xl" inputmode="decimal" autocomplete="off" @focus="($event.target as HTMLInputElement).select()" @input="amountTouched = true" /></Field>
    <Field :label="t('po.note')" v-slot="{ id }"><input :id="id" v-model="f.note" class="field" maxlength="300" autocomplete="off" /></Field>
    <p v-if="err" class="rounded-ctl bg-danger-soft p-3 text-danger" role="alert">{{ err }}</p>
  </FormSheet>
</template>
