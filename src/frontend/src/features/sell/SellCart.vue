<script setup lang="ts">
import { computed } from 'vue';
import { Percent, UserRound } from 'lucide-vue-next';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import CartLine from './CartLine.vue';
import { t } from '../../shared/i18n/index.ts';
import type { OrderItem, Order } from '../../shared/api/types.ts';

/** The bill being built: lines, totals, customer and the Charge button. Rendered beside the products (desktop) or in a sheet (phone). */
const props = defineProps<{ order: Order; lines: OrderItem[]; totals: { totalPaise: number; cgstPaise: number; sgstPaise: number; roundOffPaise: number } | null; charging: boolean; chargeLabel?: string }>();
defineEmits<{ qty: [l: OrderItem, n: number]; edit: [l: OrderItem]; remove: [l: OrderItem]; customer: []; charge: []; discount: [] }>();
const gst = computed(() => (props.totals ? props.totals.cgstPaise + props.totals.sgstPaise : 0));
</script>

<template>
  <section class="flex min-h-0 flex-1 flex-col gap-3" :aria-label="t('sell.cart')" data-ticket>
    <button type="button" class="flex min-h-12 items-center gap-2 rounded-ctl border border-line px-3 text-left hover:bg-sunk" @click="$emit('customer')">
      <UserRound class="size-5 shrink-0 text-ink-2" aria-hidden="true" />
      <span class="min-w-0 flex-1 truncate">{{ order.customer?.name ?? t('cust.walkIn') }}</span>
      <Chip v-if="order.customer && order.customer.balancePaise > 0" tone="danger">{{ t('cust.owes') }} <Money :paise="order.customer.balancePaise" /></Chip>
    </button>
    <ul v-if="lines.length" class="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
      <CartLine v-for="l in lines" :key="l.id" :line="l" @qty="(n) => $emit('qty', l, n)" @edit="$emit('edit', l)" @remove="$emit('remove', l)" />
    </ul>
    <p v-else class="flex-1 p-6 text-center text-ink-2">{{ t('sell.empty') }}</p>
    <dl class="space-y-1 border-t border-line pt-3">
      <div v-if="gst" class="flex justify-between text-ink-2"><dt>{{ t('bill.tax') }}</dt><dd><Money :paise="gst" /></dd></div>
      <div v-if="totals?.roundOffPaise" class="flex justify-between text-ink-2"><dt>{{ t('bill.roundOff') }}</dt><dd><Money :paise="totals.roundOffPaise" /></dd></div>
      <div class="flex items-baseline justify-between text-2xl font-bold"><dt>{{ t('sell.total') }}</dt><dd><Money :paise="totals?.totalPaise ?? 0" /></dd></div>
    </dl>
    <div class="grid grid-cols-[auto_1fr] gap-2">
      <Btn lg :disabled="!lines.length" :aria-label="t('bill.discount')" @click="$emit('discount')"><Percent class="size-5" aria-hidden="true" /></Btn>
      <Btn variant="primary" lg :disabled="!lines.length" :loading="charging" @click="$emit('charge')">{{ chargeLabel ?? t('sell.charge') }} · <Money :paise="totals?.totalPaise ?? 0" /></Btn>
    </div>
  </section>
</template>
