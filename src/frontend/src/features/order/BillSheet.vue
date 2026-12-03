<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Sheet from '../../shared/ui/Sheet.vue';
import Btn from '../../shared/ui/Btn.vue';
import Money from '../../shared/ui/Money.vue';
import { computeInvoice, orderLines, parseRupees, roleAtLeast } from '@pos/shared';
import Segmented from '../../shared/ui/Segmented.vue';
import { role } from '../../shared/lib/session.ts';
import type { DiscountChoice } from './discount.ts';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import { t } from '../../shared/i18n/index.ts';
import type { Order, Outlet } from '../../shared/api/types.ts';

// `change` re-opens the sheet for a bill that is already issued (owner only): a reason is required and the bill is re-issued.
const props = defineProps<{ open: boolean; order: Order; outlet: Outlet; unsent: number; loading: boolean; change?: boolean; currentDiscountPaise?: number }>();
const emit = defineEmits<{ close: []; confirm: [v: DiscountChoice & { serviceCharge: boolean; reason?: string }] }>();
const reason = ref('');
const discount = ref(0);
// A typed discount (rupees or a percentage of your choice) is for managers and owners only; the server enforces the same rule.
const canCustom = computed(() => !!role() && roleAtLeast(role()!, 'manager'));
const custom = ref(false), mode = ref<'amount' | 'percent'>('amount'), typed = ref('');
const serviceCharge = ref(false); // voluntary by law: never pre-ticked
watch(() => props.open, (o) => { if (o) { discount.value = 0; serviceCharge.value = false; custom.value = false; typed.value = ''; mode.value = 'amount'; reason.value = ''; } });

const grossBefore = computed(() => computeInvoice({ lines: orderLines(props.order.items), pricesIncludeTax: props.outlet.pricesIncludeTax, taxMode: props.outlet.taxMode, roundOff: false }).grossPaise);
/** The discount currently selected: a preset, or what was typed (checked against the bill so it can never exceed it). */
const chosen = computed(() => {
  if (!custom.value) return { bps: discount.value, paise: 0, ok: true };
  const n = Number(typed.value);
  if (!typed.value || !(n > 0)) return { bps: 0, paise: 0, ok: false };
  if (mode.value === 'percent') return n <= 100 ? { bps: Math.round(n * 100), paise: 0, ok: true } : { bps: 0, paise: 0, ok: false };
  const p = parseRupees(typed.value);
  return p !== null && p > 0 && p <= grossBefore.value ? { bps: 0, paise: p, ok: true } : { bps: 0, paise: 0, ok: false };
});
const tooBig = computed(() => custom.value && !!typed.value && !chosen.value.ok);
const reasonOk = computed(() => !props.change || reason.value.trim().length >= 3);
const confirm = () => emit('confirm', { discountBps: chosen.value.bps, discountPaise: chosen.value.paise, custom: custom.value, serviceCharge: serviceCharge.value, ...(props.change ? { reason: reason.value.trim() } : {}) });

// Same engine as the server, so the number shown here is the number that gets printed.
const calc = computed(() => computeInvoice({
  lines: orderLines(props.order.items), pricesIncludeTax: props.outlet.pricesIncludeTax, taxMode: props.outlet.taxMode,
  discount: chosen.value.paise ? { type: 'amount', paise: chosen.value.paise } : chosen.value.bps ? { type: 'percent', bps: chosen.value.bps } : null, serviceChargeBps: serviceCharge.value ? props.outlet.serviceChargeBps : 0, roundOff: props.outlet.roundOff,
}));
useShortcuts([{ keys: 'ctrl+enter', label: 'sc.generate', group: 'sc.g.sheets', inDialog: true, when: () => props.open && !props.loading && (!custom.value || chosen.value.ok) && reasonOk.value, run: confirm }]);
const rows = computed(() => [
  [t('bill.subtotal'), calc.value.grossPaise, true],
  [t('bill.discount'), -calc.value.discountPaise, !!calc.value.discountPaise],
  [t('bill.service'), calc.value.serviceChargePaise, !!calc.value.serviceChargePaise],
  [t('bill.tax'), calc.value.cgstPaise + calc.value.sgstPaise, calc.value.cgstPaise + calc.value.sgstPaise > 0],
  [t('bill.roundOff'), calc.value.roundOffPaise, calc.value.roundOffPaise !== 0],
] as const);
</script>

<template>
  <Sheet :open="open" :title="change ? t('bill.changeTitle') : t('bill.review')" @close="emit('close')">
    <p v-if="change" class="mb-3 rounded-ctl bg-info-soft p-3 text-sm text-info">{{ t('bill.changeHint') }}<template v-if="currentDiscountPaise">{{ ' ' }}{{ t('bill.changeNow') }} <Money :paise="currentDiscountPaise" />.</template></p>
    <p v-if="unsent" class="mb-3 rounded-ctl bg-accent-soft p-3 text-accent-strong">{{ unsent }} {{ t('order.notSent').toLowerCase() }} → {{ t('order.send') }}</p>
    <p class="label">{{ t('bill.discount') }}</p>
    <div class="mb-4 flex flex-wrap gap-2">
      <Btn v-for="d in [0, 500, 1000, 1500, 2000]" :key="d" :variant="!custom && discount === d ? 'selected' : 'secondary'" :aria-pressed="!custom && discount === d" @click="custom = false; discount = d">{{ d ? `${d / 100}%` : t('bill.noDiscount') }}</Btn>
      <Btn v-if="canCustom" :variant="custom ? 'selected' : 'secondary'" :aria-pressed="custom" @click="custom = true; discount = 0">{{ t('bill.custom') }}</Btn>
    </div>
    <div v-if="custom" class="mb-4 space-y-2">
      <Segmented v-model="mode" :options="[{ value: 'amount', label: t('bill.byAmount') }, { value: 'percent', label: t('bill.byPercent') }]" :label="t('bill.custom')" @update:model-value="typed = ''" />
      <input v-model="typed" class="field num text-xl" inputmode="decimal" autocomplete="off" :aria-label="t('bill.discount')" :aria-invalid="tooBig" autofocus />
      <p v-if="tooBig" class="text-sm text-danger" role="alert">{{ t('bill.customBad') }}</p>
    </div>
    <label v-if="outlet.serviceChargeEnabled && !change" class="mb-4 flex min-h-12 items-center gap-3">
      <input v-model="serviceCharge" type="checkbox" class="size-6 accent-[var(--accent)]" /><span>{{ t('bill.serviceOptIn') }} ({{ outlet.serviceChargeBps / 100 }}%)</span>
    </label>
    <dl class="mb-4 space-y-1">
      <template v-for="[label, paise, show] in rows" :key="label"><div v-if="show" class="flex justify-between text-ink-2"><dt>{{ label }}</dt><dd><Money :paise="paise" /></dd></div></template>
      <div class="flex items-baseline justify-between border-t border-line pt-2"><dt class="text-lg font-semibold">{{ t('bill.total') }}</dt><dd class="text-3xl font-bold"><Money :paise="calc.totalPaise" /></dd></div>
    </dl>
    <div v-if="change" class="mb-4"><label class="label" for="why">{{ t('bill.changeWhy') }}<span class="text-danger" aria-hidden="true"> *</span></label><input id="why" v-model="reason" class="field" maxlength="200" autocomplete="off" /></div>
    <Btn variant="primary" lg class="w-full" :loading="loading" :disabled="(custom && !chosen.ok) || !reasonOk" @click="confirm">{{ change ? t('bill.reissue') : t('bill.generate') }}</Btn>
  </Sheet>
</template>
