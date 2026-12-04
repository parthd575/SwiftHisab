import { computed, reactive, ref, watch } from 'vue';
import { parseRupees, roleAtLeast, uuidv7 } from '@pos/shared';
import type { useOrder } from '../order/actions.ts';
import { lastPaid, METHODS, paidOn, useCollect } from '../billing/collect.ts';
import { useOutletQuery } from '../../shared/api/query.ts';
import type { Bill, Invoice, PayMethod } from '../../shared/api/types.ts';
import { askApproval } from '../../shared/lib/approval.ts';
import { currentInvoice } from '../../shared/lib/invoice.ts';
import { net } from '../../shared/offline/state.ts';
import { role } from '../../shared/lib/session.ts';

/**
 * Paying on the sell screen, in one press: the bill is issued and the money recorded together, so there is no payment step after it.
 * A part payment leaves the bill open with what is still due; the next press takes the rest by any other method.
 */
export function useTill(o: ReturnType<typeof useOrder>, id: () => string, opts: { /** Issues the bill; null if it was refused. */ issue: () => Promise<unknown | null>; chooseCustomer: () => void; done: () => void }) {
  const { record, showQr, markPaid } = useCollect(id);
  const method = ref<PayMethod>('cash'), entered = ref(''), busy = ref(false);
  const qr = ref<{ paymentId: string; upiIntent: string; amount: number } | null>(null);
  const order = computed(() => o.order.data.value);
  const billed = computed(() => order.value?.status === 'billed');
  const invoice = () => (billed.value ? currentInvoice(order.value?.invoices ?? []) : undefined);
  const due = computed(() => Math.max(0, (invoice()?.totalPaise ?? o.totals.value?.totalPaise ?? 0) - paidOn(order.value)));
  const received = computed(() => (entered.value ? parseRupees(entered.value) ?? 0 : due.value));
  const change = computed(() => (method.value === 'cash' ? Math.max(0, received.value - due.value) : 0));
  const canCollect = computed(() => !!role() && roleAtLeast(role()!, 'cashier'));

  function finish(inv: { id?: string; number?: string; totalPaise: number } | undefined, changePaise: number) {
    const saved = inv?.number !== 'OFFLINE'; // a bill made offline gets its number, and can be printed, once it is sent
    lastPaid.value = { invoiceId: saved ? inv?.id : undefined, number: saved ? inv?.number : undefined, totalPaise: inv?.totalPaise ?? 0, changePaise };
    opts.done();
  }
  function pick(m: PayMethod) {
    method.value = m; entered.value = ''; qr.value = null;
    if (m === 'credit' && !order.value?.customer) opts.chooseCustomer();
  }
  async function take() {
    if (busy.value || !canCollect.value || (entered.value && !received.value)) return;
    if (method.value === 'credit' && !order.value?.customer) { opts.chooseCustomer(); return; }
    // Read before anything is sent: this desk can be swapped for the next bill while the server answers.
    const m = method.value, tendered = entered.value ? received.value : null, already = paidOn(order.value);
    busy.value = true;
    try {
      let inv: { id?: string; number?: string; totalPaise: number } | undefined = invoice();
      if (!inv) {
        const made = await opts.issue(); if (!made) return; // refused: the action already showed why
        inv = (made as Invoice).totalPaise !== undefined ? (made as Invoice) : currentInvoice(order.value?.invoices ?? []); // offline the answer is only "saved"
      }
      if (!inv) return;
      const balance = inv.totalPaise - already, amount = Math.min(tendered ?? balance, balance);
      if (amount <= 0) return finish(inv, 0); // payments kept from before the bill was edited already cover it
      // Without a UPI ID (or a connection) there is no code to show: the shop uses its own QR sticker, so it is recorded like a card payment.
      if (m === 'upi' && o.outlet.data.value?.upiVpa && net.online) { const r = await showQr.mutateAsync(amount).catch(() => null); if (r) qr.value = { ...r, amount }; return; }
      const back = m === 'cash' && tendered ? Math.max(0, tendered - balance) : 0;
      if (!await record.mutateAsync({ id: uuidv7(), method: m, amount, tendered: back ? tendered! : undefined }).then(() => true, () => false)) return;
      entered.value = '';
      if (amount === balance) finish(inv, back);
    } finally { busy.value = false; }
  }

  // While a UPI code is up, ask every few seconds whether the money has arrived.
  const bill = useOutletQuery<Bill>(() => `/orders/${id()}/bill`, { live: 3000, enabled: () => !!qr.value });
  watch(() => bill.data.value, (b) => {
    if (!qr.value || !b) return;
    if (b.order.status === 'settled') { qr.value = null; finish(b.invoice ?? undefined, 0); }
    else if (b.order.payments.some((p) => p.id === qr.value!.paymentId && p.status === 'captured')) qr.value = null; // a part payment: the rest is still due
  });
  async function confirmByHand() {
    const approval = await askApproval(); if (approval === null || !qr.value) return;
    const { paymentId, amount } = qr.value, inv = invoice(), full = amount === due.value;
    if (!await markPaid.mutateAsync({ paymentId, approval }).then(() => true, () => false)) return;
    qr.value = null;
    if (full) finish(inv, 0);
  }

  /** Alt+M steps through the ways to pay, so the keyboard never has to leave the search box. */
  const nextMethod = () => { const all = METHODS.value.map(([m]) => m); pick(all[(all.indexOf(method.value) + 1) % all.length]!); };
  return reactive({ method, entered, busy, qr, due, change, received, canCollect, billed, pick, take, confirmByHand, confirming: markPaid.isPending, nextMethod, /** UPI is chosen but the shop has no UPI ID yet; those who can add it are told where. */
    addUpi: computed(() => method.value === 'upi' && !!o.outlet.data.value && !o.outlet.data.value.upiVpa && !!role() && roleAtLeast(role()!, 'manager')) });
}
export type Till = ReturnType<typeof useTill>;
