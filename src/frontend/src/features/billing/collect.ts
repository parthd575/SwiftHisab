import { computed, ref } from 'vue';
import { Banknote, BookUser, CreditCard, Ellipsis, QrCode } from 'lucide-vue-next';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath } from '../../shared/api/query.ts';
import type { Bill, Order, PayMethod } from '../../shared/api/types.ts';
import type { ApprovalCreds } from '../../shared/lib/approval.ts';
import type { Key } from '../../shared/i18n/index.ts';
import { businessType } from '../../shared/lib/profile.ts';
import { session } from '../../shared/lib/session.ts';

export const METHOD_ICON = { cash: Banknote, upi: QrCode, card: CreditCard, other: Ellipsis, credit: BookUser };
/** Restaurants settle at the table; shops and garages can also put a bill on the customer's account (credit / khata). */
export const METHODS = computed<[PayMethod, Key][]>(() => [['cash', 'pay.cash'], ['upi', 'pay.upi'], ['card', 'pay.card'], ['other', 'pay.other'], ...(businessType() !== 'restaurant' ? [['credit', 'pay.credit'] as [PayMethod, Key]] : [])]);

/** Money taken minus money given back on an order, from the payments it lists. */
export const paidOn = (o: Order | undefined) => (o?.payments ?? []).filter((p) => p.status === 'captured').reduce((a, p) => a + (p.kind === 'payment' ? p.amountPaise : -p.amountPaise), 0);

/** The bill just paid: its slip stays in view (change due, print) until the next item is added. Kept outside the sell screen, which moves on to the next bill at once. */
export interface PaidBill { invoiceId?: string; number?: string; totalPaise: number; changePaise: number }
const paid = ref<(PaidBill & { by?: string }) | null>(null);
export const lastPaid = computed({ get: () => (paid.value && paid.value.by === session.me?.id ? paid.value : null), set: (v: PaidBill | null) => { paid.value = v && { ...v, by: session.me?.id }; } });

/** Taking money for one issued bill. Shared by the sell screen and the payment page. */
export function useCollect(id: () => string) {
  const refresh = () => [outletKey('orders'), outletKey('tables'), outletKey('jobs')];
  const record = useAction((i: { id: string; method: PayMethod; amount: number; tendered?: number }, key) =>
    api('POST', outletPath(`/orders/${id()}/payments`), { key, body: { id: i.id, method: i.method, amountPaise: i.amount, ...(i.tendered ? { tenderedPaise: i.tendered } : {}) } }),
    {
      optimistic: (c, i) => {
        const orderId = id(), orderKey = outletKey('orders', `/orders/${orderId}`), billKey = outletKey('orders', `/orders/${orderId}/bill`);
        const prevOrder = c.getQueryData<Order>(orderKey);
        const prevBill = c.getQueryData<Bill>(billKey);
        const prevOrders = c.getQueryData<{ id: string; status: string }[]>(outletKey('orders', '/orders'));
        const prevTables = c.getQueryData<{ activeOrderId: string | null; status: string }[]>(outletKey('tables', '/tables'));
        const pay = { id: i.id, kind: 'payment' as const, method: i.method, amountPaise: i.amount, status: 'captured' as const, createdAt: new Date().toISOString() };
        if (prevOrder) c.setQueryData<Order>(orderKey, { ...prevOrder, payments: [...prevOrder.payments, pay] });
        if (prevBill) {
          const nextBalance = Math.max(0, (prevBill.balancePaise ?? 0) - i.amount);
          const settled = nextBalance === 0;
          c.setQueryData<Bill>(billKey, {
            ...prevBill,
            paidPaise: prevBill.paidPaise + i.amount,
            balancePaise: nextBalance,
            order: { ...prevBill.order, status: settled ? 'settled' : prevBill.order.status, payments: [...prevBill.order.payments, pay] },
          });
          if (settled) {
            if (prevOrders) c.setQueryData(outletKey('orders', '/orders'), prevOrders.filter((o) => o.id !== orderId));
            if (prevTables) c.setQueryData(outletKey('tables', '/tables'), prevTables.map((x) => (x.activeOrderId === orderId ? { ...x, activeOrderId: null, status: 'vacant' } : x)));
          }
        }
        return () => {
          c.setQueryData(orderKey, prevOrder);
          c.setQueryData(billKey, prevBill);
          c.setQueryData(outletKey('orders', '/orders'), prevOrders);
          c.setQueryData(outletKey('tables', '/tables'), prevTables);
        };
      },
      invalidate: refresh,
    });
  const showQr = useAction((amountPaise: number, key) => api<{ paymentId: string; upiIntent: string }>('POST', outletPath(`/orders/${id()}/payments/upi-qr`), { body: { amountPaise }, key }), { invalidate: refresh });
  const markPaid = useAction((i: { paymentId: string; approval?: ApprovalCreds | null }, key) =>
    api('POST', outletPath(`/orders/${id()}/payments/${i.paymentId}/mark-paid`), { key, body: { reason: 'Customer showed payment confirmation', approval: i.approval ?? undefined } }),
    { invalidate: refresh });
  return { record, showQr, markPaid };
}
