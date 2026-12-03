<script setup lang="ts">
import { computed } from 'vue';
import { CirclePause, Pencil, Percent, UserRound } from 'lucide-vue-next';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import CartLine from './CartLine.vue';
import { t } from '../../shared/i18n/index.ts';
import { currentInvoice } from '../../shared/lib/invoice.ts';
import type { OrderItem, Order } from '../../shared/api/types.ts';

/** The bill being built: lines, totals, customer and the Charge button. Rendered beside the products (desktop) or in a sheet (phone). */
const props = defineProps<{ order: Order; lines: OrderItem[]; totals: { totalPaise: number; taxablePaise?: number; cgstPaise: number; sgstPaise: number; roundOffPaise: number } | null; inclusive?: boolean; charging: boolean; chargeLabel?: string; billed?: boolean; owner?: boolean; canEdit?: boolean; onHand?: Map<string, number>; /** Offer "hold bill, start new" beside Charge (not on a garage job). */ hold?: boolean }>();
defineEmits<{ qty: [l: OrderItem, n: number]; edit: [l: OrderItem]; remove: [l: OrderItem]; customer: []; charge: []; discount: []; reopen: []; hold: [] }>();
// A bill reopened for editing keeps what was already paid on it; that counts towards the new bill.
const paidSoFar = computed(() => props.billed ? 0 : props.order.payments.filter((p) => p.status === 'captured').reduce((a, p) => a + (p.kind === 'payment' ? p.amountPaise : -p.amountPaise), 0));
// Once the bill is issued the cart shows the bill itself (its discount, tax and total), not a fresh estimate.
const invoice = computed(() => (props.billed ? currentInvoice(props.order.invoices) : undefined));
/** The GST rate(s) on this bill, e.g. "5%" or "5% / 18%" when items differ. */
const gstRates = computed(() => [...new Set(props.lines.filter((l) => l.status !== 'voided' && l.gstRateBps > 0).map((l) => l.gstRateBps))].sort((a, b) => a - b).map((b) => `${b / 100}%`).join(' / '));
const gst = computed(() => (invoice.value ? invoice.value.cgstPaise + invoice.value.sgstPaise : props.totals ? props.totals.cgstPaise + props.totals.sgstPaise : 0));
const taxable = computed(() => (invoice.value ? invoice.value.taxablePaise : props.totals?.taxablePaise ?? 0));
const payable = computed(() => invoice.value?.totalPaise ?? props.totals?.totalPaise ?? 0);
</script>

<template>
  <section class="flex min-h-0 flex-1 flex-col gap-3" :aria-label="t('sell.cart')" data-ticket>
    <button type="button" class="flex min-h-12 items-center gap-2 rounded-ctl border border-line px-3 text-left hover:bg-sunk" @click="$emit('customer')">
      <UserRound class="size-5 shrink-0 text-ink-2" aria-hidden="true" />
      <span class="min-w-0 flex-1 truncate">{{ order.customer?.name ?? t('cust.walkIn') }}</span>
      <Chip v-if="order.customer && order.customer.balancePaise > 0" tone="danger">{{ t('cust.owes') }} <Money :paise="order.customer.balancePaise" /></Chip>
    </button>
    <TransitionGroup v-if="lines.length" tag="ul" name="line" class="relative min-h-0 flex-1 divide-y divide-line overflow-y-auto">
      <CartLine v-for="l in lines" :key="l.id" :line="l" :locked="billed" :left="onHand?.get(l.menuItemId)" @qty="(n) => $emit('qty', l, n)" @edit="$emit('edit', l)" @remove="$emit('remove', l)" />
    </TransitionGroup>
    <p v-else class="flex-1 p-6 text-center text-ink-2">{{ t('sell.empty') }}</p>
    <div v-if="billed" class="space-y-2 rounded-ctl bg-info-soft p-3 text-sm text-info" role="status">
      <p>{{ canEdit ? t('sell.billedEdit') : t('sell.billed') }}</p>
      <Btn v-if="canEdit" class="w-full" @click="$emit('reopen')"><Pencil class="size-4" aria-hidden="true" />{{ t('sell.editBill') }}</Btn>
    </div>
    <!-- Pinned: in the phone sheet a long bill scrolls behind the total and the pay key. -->
    <div class="sticky bottom-0 space-y-3 border-t border-line bg-surface pb-1 pt-3">
    <dl class="space-y-0.5 text-sm">
      <div v-if="invoice?.discountPaise" class="flex justify-between text-ink-2"><dt>{{ t('bill.discount') }}</dt><dd>−<Money :paise="invoice.discountPaise" /></dd></div>
      <div v-if="gst && inclusive && taxable" class="flex justify-between text-ink-2"><dt>{{ t('bill.taxable') }}</dt><dd><Money :paise="taxable" /></dd></div>
      <div v-if="gst" class="flex justify-between text-ink-2"><dt>{{ t('bill.tax') }}<template v-if="gstRates">{{ ' ' + gstRates }}</template><template v-if="inclusive"> ({{ t('bill.included') }})</template></dt><dd><Money :paise="gst" /></dd></div>
      <div v-if="!invoice && totals?.roundOffPaise" class="flex justify-between text-ink-2"><dt>{{ t('bill.roundOff') }}</dt><dd><Money :paise="totals.roundOffPaise" /></dd></div>
      <div class="flex items-baseline justify-between gap-3"><dt class="text-lg font-semibold">{{ t('sell.total') }}</dt><dd class="text-4xl font-bold tracking-tight"><Money :paise="payable" /></dd></div>
      <div v-if="paidSoFar" class="flex justify-between text-ok"><dt>{{ t('sell.paidSoFar') }}</dt><dd>−<Money :paise="paidSoFar" /></dd></div>
    </dl>
    <!-- Side actions are named, not guessed from icons; taking the money is the one big green key, always at the bottom. -->
    <div class="grid auto-cols-fr grid-flow-col gap-2">
      <Btn v-if="hold" :disabled="!lines.length" :title="`${t('sell.hold')} (Alt+N)`" :aria-label="t('sell.hold')" @click="$emit('hold')"><CirclePause class="size-5" aria-hidden="true" />{{ t('sell.holdShort') }}</Btn>
      <Btn :disabled="!lines.length || (billed && !owner)" :aria-label="billed ? t('bill.changeTitle') : undefined" @click="$emit('discount')"><Percent class="size-5" aria-hidden="true" />{{ t('bill.discount') }}</Btn>
    </div>
    <Btn variant="pay" lg class="!min-h-16 w-full" :disabled="!lines.length" :loading="charging" @click="$emit('charge')">
      <span class="flex min-w-0 flex-wrap items-baseline justify-center gap-x-2 text-xl leading-tight"><span class="whitespace-nowrap">{{ billed ? t('sell.collect') : (chargeLabel ?? t('sell.charge')) }}</span><Money :paise="payable" class="whitespace-nowrap" /></span>
    </Btn>
    </div>
  </section>
</template>
