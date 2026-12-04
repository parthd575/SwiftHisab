<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue';
import { CirclePause, Ellipsis, HandCoins, Pencil, Percent, UserRound } from 'lucide-vue-next';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import CartLine from './CartLine.vue';
import PaidSlip from './PaidSlip.vue';
import PayKeys from './PayKeys.vue';
import type { Till } from './till.ts';
import { lastPaid, paidOn } from '../billing/collect.ts';
const QrCode = defineAsyncComponent(() => import('../../shared/ui/QrCode.vue')); // QR lib loads only when a QR is shown
import { t } from '../../shared/i18n/index.ts';
import { currentInvoice } from '../../shared/lib/invoice.ts';
import type { OrderItem, Order } from '../../shared/api/types.ts';

/** The bill being built: lines, totals, customer, how it is paid and the Charge button. Rendered beside the products (desktop) or in a sheet (phone). */
const props = defineProps<{ order: Order; lines: OrderItem[]; totals: { totalPaise: number; taxablePaise?: number; cgstPaise: number; sgstPaise: number; roundOffPaise: number } | null; inclusive?: boolean; till: Till; charging: boolean; billed?: boolean; owner?: boolean; canEdit?: boolean; onHand?: Map<string, number>; /** A counter sale: bills can be held, and the last one paid leaves its slip here (not on a garage job). */ hold?: boolean }>();
defineEmits<{ qty: [l: OrderItem, n: number]; edit: [l: OrderItem]; remove: [l: OrderItem]; customer: []; issue: []; discount: []; reopen: []; hold: []; actions: [] }>();
// Part payments, and what was already paid on a bill reopened for editing, count towards this bill.
const paidSoFar = computed(() => paidOn(props.order));
// Once the bill is issued the cart shows the bill itself (its discount, tax and total), not a fresh estimate.
const invoice = computed(() => (props.billed ? currentInvoice(props.order.invoices) : undefined));
/** The GST rate(s) on this bill, e.g. "5%" or "5% / 18%" when items differ. */
const gstRates = computed(() => [...new Set(props.lines.filter((l) => l.status !== 'voided' && l.gstRateBps > 0).map((l) => l.gstRateBps))].sort((a, b) => a - b).map((b) => `${b / 100}%`).join(' / '));
const gst = computed(() => (invoice.value ? invoice.value.cgstPaise + invoice.value.sgstPaise : props.totals ? props.totals.cgstPaise + props.totals.sgstPaise : 0));
const taxable = computed(() => (invoice.value ? invoice.value.taxablePaise : props.totals?.taxablePaise ?? 0));
const payable = computed(() => invoice.value?.totalPaise ?? props.totals?.totalPaise ?? 0);
/** The bill just paid fills the empty cart until it is closed or the next item is added. */
const paidShown = computed(() => !!props.hold && !props.lines.length && !!lastPaid.value);
</script>

<template>
  <section class="flex min-h-0 flex-1 flex-col gap-3" :aria-label="t('sell.cart')" data-ticket>
    <button type="button" class="flex min-h-12 items-center gap-2 rounded-ctl border border-line px-3 text-left hover:bg-sunk" @click="$emit('customer')">
      <UserRound class="size-5 shrink-0 text-ink-2" aria-hidden="true" />
      <span class="min-w-0 flex-1 truncate">{{ order.customer?.name ?? t('cust.walkIn') }}</span>
      <Chip v-if="order.customer && order.customer.balancePaise > 0" tone="danger">{{ t('cust.owes') }} <Money :paise="order.customer.balancePaise" /></Chip>
    </button>
    <PaidSlip v-if="hold && lines.length" compact />
    <!-- UPI: the code takes the place of the lines until the money arrives. -->
    <div v-if="till.qr" class="min-h-0 flex-1 space-y-2 overflow-y-auto text-center">
      <QrCode :value="till.qr.upiIntent" :label="t('pay.scan')" class="!max-w-52" />
      <p class="font-semibold">{{ t('pay.scan') }} · <Money :paise="till.qr.amount" /></p>
      <p class="text-sm text-ink-2" role="status">{{ t('pay.waiting') }}</p>
      <Btn :loading="till.confirming" @click="till.confirmByHand()">{{ t('pay.gotIt') }}</Btn>
    </div>
    <TransitionGroup v-else-if="lines.length" tag="ul" name="line" class="relative min-h-0 flex-1 divide-y divide-line overflow-y-auto">
      <CartLine v-for="l in lines" :key="l.id" :line="l" :locked="billed" :left="onHand?.get(l.menuItemId)" @qty="(n) => $emit('qty', l, n)" @edit="$emit('edit', l)" @remove="$emit('remove', l)" />
    </TransitionGroup>
    <div v-else class="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto pt-2"><PaidSlip v-if="paidShown" /><p v-else class="p-4 text-center text-ink-2">{{ t('sell.empty') }}</p></div>
    <div v-if="billed && !till.busy && !till.qr" class="space-y-2 rounded-ctl bg-info-soft p-3 text-sm text-info" role="status">
      <p>{{ canEdit ? t('sell.billedEdit') : t('sell.billed') }}</p>
      <div class="flex gap-2">
        <Btn v-if="canEdit" class="flex-1" @click="$emit('reopen')"><Pencil class="size-4" aria-hidden="true" />{{ t('sell.editBill') }}</Btn>
        <Btn v-if="till.canCollect" class="flex-1" @click="$emit('actions')"><Ellipsis class="size-4" aria-hidden="true" />{{ t('pay.actions') }}</Btn>
      </div>
    </div>
    <!-- Pinned: in the phone sheet a long bill scrolls behind the total and the pay key. Nothing to pay while the last bill's slip is up. -->
    <div v-if="!paidShown" class="tear sticky bottom-0 space-y-3 bg-surface [--bite:1rem] pb-1 pt-3">
    <dl class="space-y-0.5 text-sm">
      <div v-if="invoice?.discountPaise" class="flex justify-between text-ink-2"><dt>{{ t('bill.discount') }}</dt><dd>−<Money :paise="invoice.discountPaise" /></dd></div>
      <div v-if="gst && inclusive && taxable" class="flex justify-between text-ink-2"><dt>{{ t('bill.taxable') }}</dt><dd><Money :paise="taxable" /></dd></div>
      <div v-if="gst" class="flex justify-between text-ink-2"><dt>{{ t('bill.tax') }}<template v-if="gstRates">{{ ' ' + gstRates }}</template><template v-if="inclusive"> ({{ t('bill.included') }})</template></dt><dd><Money :paise="gst" /></dd></div>
      <div v-if="!invoice && totals?.roundOffPaise" class="flex justify-between text-ink-2"><dt>{{ t('bill.roundOff') }}</dt><dd><Money :paise="totals.roundOffPaise" /></dd></div>
      <div class="flex items-baseline justify-between gap-3"><dt class="text-lg font-semibold">{{ t('sell.total') }}</dt><dd class="font-display text-4xl font-bold tracking-tight"><Money :paise="payable" /></dd></div>
      <div v-if="paidSoFar" class="flex justify-between text-ok"><dt>{{ t('sell.paidSoFar') }}</dt><dd>−<Money :paise="paidSoFar" /></dd></div>
    </dl>
    <!-- Side actions are named, not guessed from icons; taking the money is the one big green key, always at the bottom. -->
    <div v-if="!till.qr" class="grid auto-cols-fr grid-flow-col gap-2">
      <Btn v-if="hold" class="!min-h-11" :disabled="!lines.length" :title="`${t('sell.hold')} (Alt+N)`" :aria-label="t('sell.hold')" @click="$emit('hold')"><CirclePause class="size-5" aria-hidden="true" />{{ t('sell.holdShort') }}</Btn>
      <Btn class="!min-h-11" :disabled="!lines.length || (billed && !owner)" :aria-label="billed ? t('bill.changeTitle') : undefined" @click="$emit('discount')"><Percent class="size-5" aria-hidden="true" />{{ t('bill.discount') }}</Btn>
    </div>
    <PayKeys v-if="till.canCollect" :till="till" :label="t('sell.charge')" :disabled="!lines.length" />
    <p v-else-if="billed" class="flex items-center gap-3 rounded-ctl bg-sunk p-3 text-ink-2"><HandCoins class="size-6 shrink-0 text-accent-strong" aria-hidden="true" />{{ t('pay.askCashier') }}</p>
    <Btn v-else variant="primary" lg class="!min-h-16 w-full" :disabled="!lines.length" :loading="charging" @click="$emit('issue')">{{ t('bill.generate') }}</Btn>
    </div>
  </section>
</template>
