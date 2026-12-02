<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue';
import { CircleCheck, HandCoins, Percent, Printer, Ban } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import Money from '../../shared/ui/Money.vue';
const QrCode = defineAsyncComponent(() => import('../../shared/ui/QrCode.vue')); // QR lib loads only when a QR is shown
import { api } from '../../shared/api/client.ts';
import { errorMessage, useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Bill, PayMethod } from '../../shared/api/types.ts';
import { askApproval } from '../../shared/lib/approval.ts';
import { printBill } from '../../shared/print/print.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t, type Key } from '../../shared/i18n/index.ts';
import { formatMoney, parseRupees, roleAtLeast, uuidv7 } from '@pos/shared';
import { useMedia } from '../../shared/lib/media.ts';
import { role } from '../../shared/lib/session.ts';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import CustomerSheet from '../customers/CustomerSheet.vue';
import BillSheet from '../order/BillSheet.vue';
import ConfirmSheet from '../../shared/ui/ConfirmSheet.vue';
import type { Outlet } from '../../shared/api/types.ts';
import { useSetOrderCustomer } from '../customers/customers.ts';
import { businessType } from '../../shared/lib/profile.ts';

/**
 * Collecting payment for one issued bill: methods, cash change, UPI QR, credit, print, re-discount and cancel.
 * Shown as its own page (/order/:id/pay) and, on a desktop counter, inside a dialog on the sell screen.
 * It never navigates: `next` means the bill is finished with (settled, or cancelled) and the host moves on.
 */
const props = defineProps<{ id: string; /** Shown inside a dialog: its keyboard shortcuts must work there. */ inDialog?: boolean }>();
const emit = defineEmits<{ next: [] }>();
const pickCustomer = ref(false), changing = ref(false), confirming = ref(false);
const outletRec = useOutletQuery<Outlet>(() => '', { stale: 60_000 });
// Owner only, and only while nothing has been paid: the bill is cancelled with a credit note and re-issued with the new discount.
const canChangeDiscount = computed(() => role() === 'owner' && (bill.data.value?.paidPaise ?? 1) === 0 && bill.data.value?.order.status === 'billed');
const setCustomer = useSetOrderCustomer(() => props.id);
// Polling at 3s doubles as the UPI "did they pay yet?" check until the gateway webhook pushes instead.
const bill = useOutletQuery<Bill>(() => `/orders/${props.id}/bill`, { live: 3000 });
const method = ref<PayMethod>('cash');
const entered = ref('');          // rupees typed by the cashier (cash received, or the part being paid by this method)
const qr = ref<{ paymentId: string; upiIntent: string } | null>(null);
const lastChange = ref(0);

// Captains can bill but not collect: show the balance, hide controls that could only fail.
const canCollect = computed(() => !!role() && roleAtLeast(role()!, 'cashier'));
const balance = computed(() => bill.data.value?.balancePaise ?? 0);
const received = computed(() => (entered.value ? parseRupees(entered.value) ?? 0 : balance.value));
const applied = computed(() => Math.min(received.value, balance.value));
const change = computed(() => (method.value === 'cash' ? Math.max(0, received.value - balance.value) : 0));
const chips = computed(() => [...new Set([balance.value, ...[100, 500, 2000].map((s) => Math.ceil(balance.value / (s * 100)) * s * 100)])].filter((v) => v >= balance.value).slice(0, 4));
const refresh = () => [outletKey('orders'), outletKey('tables')];

const record = useAction((i: { id: string; amount: number; tendered?: number }, key) =>
  api('POST', outletPath(`/orders/${props.id}/payments`), { key, body: { id: i.id, method: method.value, amountPaise: i.amount, ...(i.tendered ? { tenderedPaise: i.tendered } : {}) } }),
  {
    optimistic: (c, i) => {
      const billKey = outletKey('orders', `/orders/${props.id}/bill`);
      const prevBill = c.getQueryData<Bill>(billKey);
      const prevOrders = c.getQueryData<{ id: string; status: string }[]>(outletKey('orders', '/orders'));
      const prevTables = c.getQueryData<{ activeOrderId: string | null; status: string }[]>(outletKey('tables', '/tables'));
      if (prevBill) {
        const nextPaid = prevBill.paidPaise + i.amount;
        const nextBalance = Math.max(0, (prevBill.balancePaise ?? 0) - i.amount);
        const settled = nextBalance === 0;
        const pay = { id: i.id, kind: 'payment' as const, method: method.value, amountPaise: i.amount, status: 'captured' as const, createdAt: new Date().toISOString() };
        c.setQueryData<Bill>(billKey, {
          ...prevBill,
          paidPaise: nextPaid,
          balancePaise: nextBalance,
          order: { ...prevBill.order, status: settled ? 'settled' : prevBill.order.status, payments: [...prevBill.order.payments, pay] },
        });
        if (settled) {
          if (prevOrders) c.setQueryData(outletKey('orders', '/orders'), prevOrders.filter((o) => o.id !== props.id));
          if (prevTables) c.setQueryData(outletKey('tables', '/tables'), prevTables.map((t) => (t.activeOrderId === props.id ? { ...t, activeOrderId: null, status: 'vacant' } : t)));
        }
      }
      return () => {
        c.setQueryData(billKey, prevBill);
        c.setQueryData(outletKey('orders', '/orders'), prevOrders);
        c.setQueryData(outletKey('tables', '/tables'), prevTables);
      };
    },
    invalidate: refresh,
    onSuccess: () => { lastChange.value = change.value; entered.value = ''; },
  });

const rediscount = useAction((i: { discountBps: number; discountPaise: number; reason: string }, key) => api<{ invoice: { number: string } }>('POST', outletPath(`/orders/${props.id}/rediscount`), { key, body: {
  reason: i.reason, discount: i.discountPaise ? { type: 'amount', paise: i.discountPaise } : i.discountBps ? { type: 'percent', bps: i.discountBps } : null,
} }), { invalidate: refresh, onSuccess: (r) => { changing.value = false; toast(t('bill.changed', { number: r.invoice.number })); } });

// Cancelling an issued, unpaid bill: it is cancelled with a credit note (never deleted), stock goes back, and the order closes. Staff need a manager's PIN.
const canCancel = computed(() => !!bill.data.value?.invoice && (bill.data.value?.paidPaise ?? 1) === 0 && bill.data.value?.order.status === 'billed');
const cancelBill = useAction((i: { reason: string; approval?: Awaited<ReturnType<typeof askApproval>> }, key) =>
  api<{ number: string }>('POST', outletPath(`/invoices/${bill.data.value!.invoice!.id}/credit-note`), { key, body: { reason: i.reason, approval: i.approval ?? undefined } }),
  { invalidate: refresh, onSuccess: () => { toast(t('pay.cancelled', { number: bill.data.value?.invoice?.number ?? '' })); emit('next'); } });
async function doCancel() {
  confirming.value = false;
  const approval = await askApproval(); if (approval === null) return;   // staff need a manager's PIN; an admin or manager goes straight through
  cancelBill.mutate({ reason: 'Cancelled at the payment screen', approval });
}

const showQr = useAction((_: void, key) => api<{ paymentId: string; upiIntent: string }>('POST', outletPath(`/orders/${props.id}/payments/upi-qr`), { body: { amountPaise: applied.value }, key }),
  { onSuccess: (r) => { qr.value = r; }, invalidate: refresh });

const markPaid = useAction((i: { paymentId: string; approval?: Awaited<ReturnType<typeof askApproval>> }, key) =>
  api('POST', outletPath(`/orders/${props.id}/payments/${i.paymentId}/mark-paid`), { key, body: { reason: 'Customer showed payment confirmation', approval: i.approval } }),
  { invalidate: refresh, onSuccess: () => { qr.value = null; } });
async function confirmByHand() {
  const approval = await askApproval(); if (approval === null || !qr.value) return;
  markPaid.mutate({ paymentId: qr.value.paymentId, approval });
}
// Printing counts on the server: the first print is the original, later ones are watermarked duplicates and audited.
const printing = ref(false);
async function printIt(b: Bill) {
  if (!b.invoice) return;
  printing.value = true;
  try { await printBill(b.invoice.id, b.order.table?.name); } catch (e) { toast(errorMessage(e), 'error'); } finally { printing.value = false; }
}
// Restaurants settle at the table; shops and garages can also put a bill on the customer's account (credit / khata).
const METHODS = computed<[PayMethod, Key][]>(() => [['cash', 'pay.cash'], ['upi', 'pay.upi'], ['card', 'pay.card'], ['other', 'pay.other'], ...(businessType() !== 'restaurant' ? [['credit', 'pay.credit'] as [PayMethod, Key]] : [])]);

// Keyboard flow: 1-4 pick the method and drop the cursor in the amount box; Enter there records it (empty = exact balance).
const amt = ref<HTMLInputElement>();
const nextBtn = ref<{ $el: HTMLElement }>();
// While one of this panel's own sheets is open (confirm, discount, customer), its keys belong to that sheet.
const subSheet = () => confirming.value || changing.value || pickCustomer.value;
const finished = computed(() => ['settled', 'cancelled'].includes(bill.data.value?.order.status ?? ''));
const fine = useMedia('(pointer: fine)'); // never pop a soft keyboard on a touch screen
const focusAmount = async () => { await nextTick(); if (fine.value) amt.value?.focus(); };
function pick(m: PayMethod) { method.value = m; qr.value = null; entered.value = ''; focusAmount(); }
function submit() {
  if (!applied.value) return;
  if (method.value === 'upi') showQr.mutate();
  else record.mutate({ id: uuidv7(), amount: applied.value, tendered: method.value === 'cash' && change.value ? received.value : undefined });
}
watch(amt, (el) => { if (el && fine.value) el.focus(); });
watch(finished, async (f) => { if (f) { await nextTick(); nextBtn.value?.$el.focus(); } }, { immediate: true, flush: 'post' });
useShortcuts([
  ...METHODS.value.map(([m, k], n): { keys: string; label: Key; group: Key; run: () => void; when: () => boolean; inDialog?: boolean } => ({ keys: String(n + 1), label: k, group: 'sc.g.pay', run: () => pick(m), when: () => canCollect.value && !finished.value && !subSheet(), inDialog: props.inDialog })),
  { keys: 'alt+p', label: 'sc.printBill', group: 'sc.g.pay', run: () => { const b = bill.data.value; if (b) printIt(b); }, when: () => !!bill.data.value?.invoice && !printing.value && !subSheet(), inDialog: props.inDialog },
]);
</script>

<template>
  <div class="space-y-4">
    <AsyncState :q="bill">
      <template #default="{ data }">
        <section v-if="data.order.status === 'settled' || data.order.status === 'cancelled'" class="card pop space-y-4 p-6 text-center">
          <CircleCheck class="mx-auto size-16 text-ok" aria-hidden="true" />
          <h1 class="text-2xl font-bold">{{ t('pay.settled') }}</h1>
          <p class="num text-ink-2">{{ data.invoice?.number }} · <Money :paise="data.invoice?.totalPaise ?? 0" /></p>
          <p v-if="lastChange" class="rounded-ctl bg-accent-soft p-4 text-accent-strong">{{ t('pay.change') }}<br><span class="text-4xl font-bold"><Money :paise="lastChange" /></span></p>
          <Btn lg class="w-full" :loading="printing" @click="printIt(data)"><Printer class="size-5" aria-hidden="true" />{{ t('print.bill') }}</Btn>
          <Btn ref="nextBtn" variant="primary" lg class="w-full" @click="emit('next')">{{ t(businessType() === 'restaurant' ? 'pay.next' : 'pay.nextBill') }}</Btn>
        </section>

        <template v-else>
          <section class="card p-4 text-center">
            <p class="num text-ink-2">{{ data.invoice?.number }}</p>
            <p v-if="data.invoice?.discountPaise" class="num text-sm text-ink-2">{{ t('bill.discount') }} −<Money :paise="data.invoice.discountPaise" /></p>
            <p class="text-ink-2">{{ t('bill.balance') }}</p>
            <p class="text-5xl font-bold"><Money :paise="balance" /></p>
            <p v-if="data.paidPaise" class="num mt-1 text-ok">{{ t('bill.paid') }} <Money :paise="data.paidPaise" /> / <Money :paise="data.invoice?.totalPaise ?? 0" /></p>
          </section>

          <!-- Secondary actions live in one quiet toolbar so the only filled buttons on screen are the ones that move money. -->
          <div class="card grid grid-flow-col auto-cols-fr divide-x divide-line overflow-hidden text-sm font-medium" role="toolbar" :aria-label="t('pay.actions')">
            <button type="button" class="flex min-h-12 items-center justify-center gap-2 px-2 hover:bg-sunk disabled:opacity-60" :disabled="printing" :title="`${t('print.bill')} (Alt+P)`" @click="printIt(data)"><Printer class="size-5" aria-hidden="true" />{{ t('print.bill') }}</button>
            <button v-if="canChangeDiscount" type="button" class="flex min-h-12 items-center justify-center gap-2 px-2 hover:bg-sunk" @click="changing = true"><Percent class="size-5" aria-hidden="true" />{{ t('bill.discount') }}</button>
          </div>
          <p v-if="!canCollect" class="card flex items-center gap-3 p-4 text-ink-2"><HandCoins class="size-6 shrink-0 text-accent" aria-hidden="true" />{{ t('pay.askCashier') }}</p>
          <Segmented v-if="canCollect" :model-value="method" :options="METHODS.map(([m, k]) => ({ value: m, label: t(k) }))" :label="t('pay.method')" @update:model-value="pick" />

          <section v-if="canCollect && method === 'upi' && qr" class="card space-y-3 p-4 text-center">
            <QrCode :value="qr.upiIntent" :label="t('pay.scan')" />
            <p class="font-semibold">{{ t('pay.scan') }} · <Money :paise="applied" /></p>
            <p class="text-ink-2" role="status">{{ t('pay.waiting') }}</p>
            <Btn variant="ghost" :loading="markPaid.isPending.value" @click="confirmByHand">{{ t('approve.title') }}</Btn>
          </section>

          <section v-else-if="canCollect" class="card space-y-3 p-4">
            <div v-if="method === 'credit'" class="space-y-2">
              <button type="button" class="flex min-h-14 w-full items-center justify-between gap-2 rounded-ctl border border-line px-3 text-left hover:bg-sunk" @click="pickCustomer = true">
                <span class="min-w-0 truncate font-medium">{{ data.order.customer?.name ?? t('pay.chooseCustomer') }}</span>
                <span v-if="data.order.customer" class="text-sm text-ink-2">{{ t('cust.owes') }} <Money :paise="data.order.customer.balancePaise" /></span>
              </button>
              <p v-if="!data.order.customer" class="text-sm text-ink-2">{{ t('pay.creditNeeds') }}</p>
            </div>
            <label class="label" for="amt">{{ method === 'cash' ? t('pay.received') : t('pay.amount') }} (₹)</label>
            <input id="amt" ref="amt" v-model="entered" :autofocus="inDialog && fine" class="field num text-2xl" inputmode="decimal" :placeholder="String(balance / 100)" @keydown.enter.prevent="submit" @keydown.esc.stop="amt?.blur()" />
            <div v-if="method === 'cash'" class="grid grid-cols-4 gap-2">
              <Btn v-for="c in chips" :key="c" class="!px-1" @click="entered = String(c / 100)">{{ c === balance ? t('pay.exact') : formatMoney(c) }}</Btn>
            </div>
            <p v-if="change" class="rounded-ctl bg-accent-soft p-3 text-center text-accent-strong">{{ t('pay.change') }}: <span class="text-2xl font-bold"><Money :paise="change" /></span></p>
            <Btn v-if="method === 'upi'" variant="primary" lg class="w-full" :loading="showQr.isPending.value" :disabled="!applied" @click="showQr.mutate()">{{ t('pay.scan') }}</Btn>
            <Btn v-else variant="primary" lg class="w-full" :loading="record.isPending.value" :disabled="!applied || (method === 'credit' && !data.order.customer)" @click="record.mutate({ id: uuidv7(), amount: applied, tendered: method === 'cash' && change ? received : undefined })">{{ t('pay.record') }} · <Money :paise="applied" /></Btn>
          </section>

          <Btn v-if="canCancel" lg class="w-full !border-danger text-danger" :loading="cancelBill.isPending.value" @click="confirming = true"><Ban class="size-5" aria-hidden="true" />{{ t('pay.cancelBill') }}</Btn>
        </template>
      </template>
    </AsyncState>
    <ConfirmSheet :open="confirming" :title="t('pay.cancelAsk', { number: bill.data.value?.invoice?.number ?? '' })" :message="t('pay.cancelBody')" :confirm-label="t('pay.cancelYes')" @close="confirming = false" :busy="cancelBill.isPending.value" @confirm="doCancel" />
    <BillSheet v-if="bill.data.value && outletRec.data.value" :open="changing" :order="bill.data.value.order" :outlet="outletRec.data.value" :unsent="0" :loading="rediscount.isPending.value" change :current-discount-paise="bill.data.value.invoice?.discountPaise"
      @close="changing = false" @confirm="(v) => rediscount.mutate({ discountBps: v.discountBps, discountPaise: v.discountPaise, reason: v.reason ?? '' })" />
    <CustomerSheet :open="pickCustomer" :current="bill.data.value?.order.customerId" @close="pickCustomer = false" @pick="(c) => setCustomer.mutate(c?.id ?? null, { onSuccess: () => (pickCustomer = false) })" />
  </div>
</template>
