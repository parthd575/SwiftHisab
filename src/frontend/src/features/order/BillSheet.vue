<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Sheet from '../../shared/ui/Sheet.vue';
import Btn from '../../shared/ui/Btn.vue';
import Money from '../../shared/ui/Money.vue';
import { computeInvoice, orderLines } from '@pos/shared';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import { t } from '../../shared/i18n/index.ts';
import type { Order, Outlet } from '../../shared/api/types.ts';

const props = defineProps<{ open: boolean; order: Order; outlet: Outlet; unsent: number; loading: boolean }>();
const emit = defineEmits<{ close: []; confirm: [v: { discountBps: number; serviceCharge: boolean }] }>();
const discount = ref(0);
const serviceCharge = ref(false); // voluntary by law: never pre-ticked
watch(() => props.open, (o) => { if (o) { discount.value = 0; serviceCharge.value = false; } });

// Same engine as the server, so the number shown here is the number that gets printed.
const calc = computed(() => computeInvoice({
  lines: orderLines(props.order.items), pricesIncludeTax: props.outlet.pricesIncludeTax, taxMode: props.outlet.taxMode,
  discount: discount.value ? { type: 'percent', bps: discount.value } : null, serviceChargeBps: serviceCharge.value ? props.outlet.serviceChargeBps : 0, roundOff: props.outlet.roundOff,
}));
useShortcuts([{ keys: 'ctrl+enter', label: 'sc.generate', group: 'sc.g.sheets', inDialog: true, when: () => props.open && !props.loading, run: () => emit('confirm', { discountBps: discount.value, serviceCharge: serviceCharge.value }) }]);
const rows = computed(() => [
  [t('bill.subtotal'), calc.value.grossPaise, true],
  [t('bill.discount'), -calc.value.discountPaise, !!calc.value.discountPaise],
  [t('bill.service'), calc.value.serviceChargePaise, !!calc.value.serviceChargePaise],
  [t('bill.tax'), calc.value.cgstPaise + calc.value.sgstPaise, calc.value.cgstPaise + calc.value.sgstPaise > 0],
  [t('bill.roundOff'), calc.value.roundOffPaise, calc.value.roundOffPaise !== 0],
] as const);
</script>

<template>
  <Sheet :open="open" :title="t('bill.review')" @close="emit('close')">
    <p v-if="unsent" class="mb-3 rounded-ctl bg-accent-soft p-3 text-accent-strong">{{ unsent }} {{ t('order.notSent').toLowerCase() }} → {{ t('order.send') }}</p>
    <p class="label">{{ t('bill.discount') }}</p>
    <div class="mb-4 flex flex-wrap gap-2">
      <Btn v-for="d in [0, 500, 1000, 1500, 2000]" :key="d" :variant="discount === d ? 'primary' : 'secondary'" :aria-pressed="discount === d" @click="discount = d">{{ d ? `${d / 100}%` : t('bill.noDiscount') }}</Btn>
    </div>
    <label v-if="outlet.serviceChargeEnabled" class="mb-4 flex min-h-12 items-center gap-3">
      <input v-model="serviceCharge" type="checkbox" class="size-6 accent-[var(--accent)]" /><span>{{ t('bill.serviceOptIn') }} ({{ outlet.serviceChargeBps / 100 }}%)</span>
    </label>
    <dl class="mb-4 space-y-1">
      <template v-for="[label, paise, show] in rows" :key="label"><div v-if="show" class="flex justify-between text-ink-2"><dt>{{ label }}</dt><dd><Money :paise="paise" /></dd></div></template>
      <div class="flex items-baseline justify-between border-t border-line pt-2"><dt class="text-lg font-semibold">{{ t('bill.total') }}</dt><dd class="text-3xl font-bold"><Money :paise="calc.totalPaise" /></dd></div>
    </dl>
    <Btn variant="primary" lg class="w-full" :loading="loading" @click="emit('confirm', { discountBps: discount, serviceCharge })">{{ t('bill.generate') }}</Btn>
  </Sheet>
</template>
