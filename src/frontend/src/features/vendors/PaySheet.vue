<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { formatMoney, parseRupees, rupeesText } from '@pos/shared';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import { t, type Key } from '../../shared/i18n/index.ts';
import type { PayMethodV } from './purchasing.ts';

/** Money paid to a vendor: against one bill, or on account. The amount starts at what is due. */
const props = defineProps<{ open: boolean; vendorName: string; duePaise: number; bill?: { id: string; billNo: string | null } | null; busy?: boolean }>();
const emit = defineEmits<{ close: []; save: [body: object] }>();
const METHODS: PayMethodV[] = ['cash', 'upi', 'bank', 'card', 'other'];
const f = reactive({ amount: '', method: 'cash' as PayMethodV, ref: '', note: '' });
const err = ref('');
watch(() => props.open, (o) => { if (o) { err.value = ''; Object.assign(f, { amount: props.duePaise > 0 ? rupeesText(props.duePaise) : '', method: 'cash', ref: '', note: '' }); } });
function submit() {
  const paise = parseRupees(f.amount);
  if (!paise) { err.value = t('err.required'); return; }
  if (props.bill && paise > props.duePaise) { err.value = t('err.overpaid'); return; }
  emit('save', { amountPaise: paise, method: f.method, receiptId: props.bill?.id, ref: f.ref.trim() || undefined, note: f.note.trim() || undefined });
}
</script>

<template>
  <FormSheet :open="open" :title="t('po.payTitle', { name: vendorName })" :busy="busy" :submit-label="t('po.pay')" @close="emit('close')" @submit="submit">
    <p v-if="bill" class="rounded-ctl bg-sunk p-3 text-sm">{{ t('po.payingBill', { no: bill.billNo ?? '—' }) }}</p>
    <Field :label="`${t('pay.amount')} (₹)`" required :error="err" :hint="duePaise > 0 ? `${t('po.due')}: ${formatMoney(duePaise)}` : undefined" v-slot="{ id }"><input :id="id" v-model="f.amount" class="field num text-2xl" inputmode="decimal" autocomplete="off" autofocus @focus="($event.target as HTMLInputElement).select()" /></Field>
    <Field :label="t('pay.method')" v-slot="{ id }"><select :id="id" v-model="f.method" class="field"><option v-for="m in METHODS" :key="m" :value="m">{{ m === 'bank' ? t('po.bank') : t(`pay.${m}` as Key) }}</option></select></Field>
    <Field :label="t('po.ref')" v-slot="{ id }"><input :id="id" v-model="f.ref" class="field" maxlength="60" autocomplete="off" /></Field>
    <Field :label="t('po.note')" v-slot="{ id }"><input :id="id" v-model="f.note" class="field" maxlength="300" autocomplete="off" /></Field>
  </FormSheet>
</template>
