import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useQueryClient, type QueryClient } from '@tanstack/vue-query';
import { computeInvoice, mergeSettings, orderLines, uuidv7 } from '@pos/shared';
import { printKots } from '../../shared/print/print.ts';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { businessType } from '../../shared/lib/profile.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Bill, Invoice, Kot, MenuItem, Modifier, Order, OrderItem, Outlet } from '../../shared/api/types.ts';
import { t } from '../../shared/i18n/index.ts';
import { readBetweenWrites, serial, writing } from '../../shared/lib/serial.ts';
import { toast } from '../../shared/lib/toast.ts';
import type { ApprovalCreds } from '../../shared/lib/approval.ts';
import { net } from '../../shared/offline/state.ts';

export const orderKey = (id: string) => outletKey('orders', `/orders/${id}`);

/** Seeds an empty order in the query cache so offline-created orders open immediately without a skeleton. */
export function seedOrder(qc: QueryClient, id: string, opts: { channel: string; table?: { id: string; name: string } | null; pax?: number | null }) {
  const openedAt = new Date().toISOString();
  const prevOrders = qc.getQueryData<Record<string, unknown>[]>(outletKey('orders', '/orders'));
  const prevOrder = qc.getQueryData<Order>(orderKey(id));
  qc.setQueryData<Order>(orderKey(id), {
    id, status: 'open', channel: opts.channel, tableId: opts.table?.id ?? null, table: opts.table ?? null,
    pax: opts.pax ?? null, customerId: null, customer: null, openedAt, items: [], payments: [], invoices: [],
    estimate: { grossPaise: 0, serviceChargePaise: 0, taxPaise: 0, totalPaise: 0 },
  });
  qc.setQueryData(outletKey('orders', '/orders'), [
    { id, channel: opts.channel, status: 'open', tableId: opts.table?.id ?? null, tableName: opts.table?.name ?? null, customerName: null, jobId: null, jobNo: null, pax: opts.pax ?? null, openedAt, closedAt: null, captainId: null, subtotalPaise: 0 },
    ...(prevOrders ?? []),
  ]);
  return () => {
    qc.setQueryData(orderKey(id), prevOrder);
    qc.setQueryData(outletKey('orders', '/orders'), prevOrders);
  };
}

export interface AddInput { id: string; item: MenuItem; modifiers: Modifier[]; qty: number; note?: string }
interface LinePayload { id: string; menuItemId: string; qty: number; modifierIds: string[]; note?: string | null }

/** Everything a screen needs to read and change one order. Writes are optimistic, serialised and idempotent. */
/** `live` is how often the order is re-read for changes made on another device (a restaurant shares tables between captains, so it polls quickly). */
export function useOrder(id: () => string, { live = 6000 }: { live?: number } = {}) {
  const qc = useQueryClient();
  // Every change to an order goes through `serial(id)`. A copy read while changes are still going out would put old quantities back.
  const order = useOutletQuery<Order>(() => `/orders/${id()}`, { live, read: (load) => { const orderId = id(); return readBetweenWrites(orderId, load, () => qc.getQueryData<Order>(orderKey(orderId))); } });
  const outlet = useOutletQuery<Outlet>(() => '', { stale: 60_000 });
  const base = () => outletPath(`/orders/${id()}`);
  const settings = computed(() => mergeSettings(outlet.data.value?.settings));

  /** Instant totals from the same tax engine the server uses. Service charge is opt-in, so it is excluded here. */
  const totals = computed(() => order.data.value && outlet.data.value
    ? computeInvoice({ lines: orderLines(order.data.value.items), pricesIncludeTax: outlet.data.value.pricesIncludeTax, taxMode: outlet.data.value.taxMode, roundOff: outlet.data.value.roundOff })
    : null);

  const edit = (c: QueryClient, fn: (o: Order) => Order) => {
    const prev = c.getQueryData<Order>(orderKey(id()));
    if (prev) c.setQueryData(orderKey(id()), fn(prev));
    return () => c.setQueryData(orderKey(id()), prev);
  };
  const mapItem = (itemId: string, fn: (i: OrderItem) => OrderItem) => (o: Order): Order => ({ ...o, items: o.items.map((i) => (i.id === itemId ? fn(i) : i)) });
  const refresh = () => (writing(id()) ? [] : [orderKey(id()), outletKey('tables')]); // the last write of a burst refreshes for all of them

  const post = (line: LinePayload, key: string) => serial(id(), () => api('POST', `${base()}/items`, { body: { items: [line] }, key }));

  const add = useAction((i: AddInput, key) => post({ id: i.id, menuItemId: i.item.id, qty: i.qty, modifierIds: i.modifiers.map((m) => m.id), note: i.note }, key), {
    optimistic: (c, i) => edit(c, (o) => ({ ...o, items: [...o.items, {
      id: i.id, orderId: o.id, menuItemId: i.item.id, name: i.item.name, qty: i.qty, unit: i.item.unit, unitPricePaise: i.item.basePricePaise,
      modifiers: i.modifiers.map((m) => ({ id: m.id, groupId: m.groupId, group: '', kind: '', name: m.name, priceDeltaPaise: m.priceDeltaPaise })),
      modifierTotalPaise: i.modifiers.reduce((a, m) => a + m.priceDeltaPaise, 0), gstRateBps: i.item.gstRateBps, hsnSac: i.item.hsnSac,
      vegType: i.item.vegType, course: 1, status: 'pending' as const, kotId: null, note: i.note ?? null, stationId: i.item.stationId,
    }] })),
    invalidate: refresh,
  });

  const setQty = useAction((i: { line: OrderItem; qty: number }, key) =>
    serial(id(), () => api('PATCH', `${base()}/items/${i.line.id}`, { body: { qty: i.qty }, key }), `qty:${i.line.id}`), {
    optimistic: (c, i) => edit(c, mapItem(i.line.id, (l) => ({ ...l, qty: i.qty }))),
    invalidate: refresh,
  });

  const undoRemove = useAction((line: OrderItem, key) => post({ id: uuidv7(), menuItemId: line.menuItemId, qty: line.qty, modifierIds: line.modifiers.map((m) => m.id), note: line.note }, key), { invalidate: refresh });

  /** Removing an unsent line is free (no kitchen impact) and undoable; no confirmation dialog needed. */
  const remove = useAction((line: OrderItem, key) =>
    serial(id(), () => api('POST', `${base()}/items/${line.id}/void`, { body: { reason: 'Removed before sending' }, key })), {
    optimistic: (c, line) => edit(c, mapItem(line.id, (l) => ({ ...l, status: 'voided' as const }))),
    onSuccess: (_o, line) => toast(t('order.removed', { name: line.name }), 'ok', { label: t('common.undo'), run: () => undoRemove.mutate(line) }),
    invalidate: refresh,
  });

  const fireNow = (key?: string) => serial(id(), () => api<{ kots: Kot[] }>('POST', `${base()}/kots`, { body: {}, key }));
  const fire = useAction((_: void, key) => fireNow(key), {
    onSuccess: (r) => {
      toast(t('order.sentToast', { n: r.kots.map((k) => k.kotNumber).join(', ') }));
      if (settings.value.print.autoPrintKot) printKots(r.kots, order.data.value?.table?.name).catch(() => undefined);
    },
    invalidate: () => [...refresh(), outletKey('kots')],
  });

  /** Voiding something the kitchen already has: reason + manager approval, audited server-side. */
  const voidSent = useAction((i: { line: OrderItem; reason: string; approval?: ApprovalCreds }, key) =>
    serial(id(), () => api('POST', `${base()}/items/${i.line.id}/void`, { body: { reason: i.reason, approval: i.approval }, key })),
    { invalidate: () => [...refresh(), outletKey('kots')] });

  const cancel = useAction((i: { reason: string; approval?: ApprovalCreds }, key) => api('POST', `${base()}/cancel`, { body: i, key }),
    { invalidate: refresh });

  // Table operations: all three are idempotent-keyed writes that refresh the order, floor and (for merges) the kitchen board.
  const setPax = useAction((pax: number, key) => api('PATCH', base(), { body: { pax }, key }), { invalidate: refresh });
  const shift = useAction((tableId: string, key) => api('POST', `${base()}/shift`, { body: { tableId }, key }), { invalidate: refresh });
  const merge = useAction((sourceOrderIds: string[], key) => api('POST', `${base()}/merge`, { body: { sourceOrderIds }, key }), { invalidate: () => [...refresh(), outletKey('kots'), outletKey('orders')] });

  /** Owner only: change the discount of a bill that is already issued (the old bill is cancelled with a credit note and a new one issued). */
  const rediscount = useAction((i: { discountBps: number; discountPaise: number; reason: string }, key) => api<{ invoice: Invoice }>('POST', `${base()}/rediscount`, { key, body: {
    reason: i.reason, discount: i.discountPaise ? { type: 'amount', paise: i.discountPaise } : i.discountBps ? { type: 'percent', bps: i.discountBps } : null,
  } }), { invalidate: () => [...refresh(), outletKey('reports')] });

  /** Billing sends anything still unsent first, so the kitchen never misses an item that was billed. */
  const bill = useAction((i: { hasUnsent: boolean; discountBps: number; discountPaise?: number; serviceCharge: boolean; approval?: ApprovalCreds }, key) => {
    const path = base(); // the screen may move to another bill while this one waits its turn
    // In the same queue as the taps before it, so a quantity still on its way is saved before the bill is made.
    return serial(id(), async () => {
      if (i.hasUnsent && net.online) await api('POST', `${path}/kots`, { body: {} });
      return api<Invoice>('POST', `${path}/invoice`, { key, body: {
        waiveServiceCharge: !i.serviceCharge, approval: i.approval,
        ...(i.discountPaise ? { discount: { type: 'amount', paise: i.discountPaise } } : i.discountBps ? { discount: { type: 'percent', bps: i.discountBps } } : {}),
      } });
    });
  }, {
    optimistic: (c, i) => {
      const prevOrder = c.getQueryData<Order>(orderKey(id()));
      const prevBill = c.getQueryData<Bill>(outletKey('orders', `/orders/${id()}/bill`));
      const prevOrders = c.getQueryData<{ id: string; status: string }[]>(outletKey('orders', '/orders'));
      const out = c.getQueryData<Outlet>(outletKey(''));
      if (prevOrder && out) {
        const calc = computeInvoice({
          lines: orderLines(prevOrder.items),
          pricesIncludeTax: out.pricesIncludeTax,
          taxMode: out.taxMode,
          roundOff: out.roundOff,
          discount: i.discountPaise ? { type: 'amount', paise: i.discountPaise } : i.discountBps ? { type: 'percent', bps: i.discountBps } : undefined,
          serviceChargeBps: !i.serviceCharge || !out.serviceChargeEnabled ? 0 : out.serviceChargeBps,
        });
        const inv: Invoice = {
          id: uuidv7(), number: 'OFFLINE', totalPaise: calc.totalPaise, discountPaise: calc.discountPaise,
          serviceChargePaise: calc.serviceChargePaise, taxablePaise: calc.taxablePaise,
          cgstPaise: calc.cgstPaise, sgstPaise: calc.sgstPaise, roundOffPaise: calc.roundOffPaise,
        };
        const billedOrder: Order = {
          ...prevOrder, status: 'billed',
          invoices: [...prevOrder.invoices, { ...inv, documentType: 'tax_invoice', originalInvoiceId: null }],
        };
        c.setQueryData(orderKey(id()), billedOrder);
        c.setQueryData<Bill>(outletKey('orders', `/orders/${id()}/bill`), {
          order: billedOrder, invoice: inv, paidPaise: 0, balancePaise: inv.totalPaise,
        });
        if (prevOrders) c.setQueryData(outletKey('orders', '/orders'), prevOrders.map((o) => (o.id === id() ? { ...o, status: 'billed' } : o)));
      }
      return () => {
        c.setQueryData(orderKey(id()), prevOrder);
        c.setQueryData(outletKey('orders', `/orders/${id()}/bill`), prevBill);
        c.setQueryData(outletKey('orders', '/orders'), prevOrders);
      };
    },
    invalidate: () => [...refresh(), outletKey('kots'), ...(businessType() === 'restaurant' ? [] : [outletKey('menu'), outletKey('stock')])],
  });

  /**
   * Admin or manager: take an issued, unpaid or part-paid bill back to editing. The server cancels it with a credit note (stock comes back,
   * payments stay) and the next Charge issues a replacement. Needs the server (it numbers the credit note), so it is never queued offline.
   */
  const reopen = useAction((_: void, key) => serial(id(), () => api<Order>('POST', `${base()}/reopen`, { body: {}, key })), {
    onSuccess: (o) => { if ('id' in o) qc.setQueryData(orderKey(id()), o); },
    invalidate: () => [...refresh(), outletKey('orders'), outletKey('items'), outletKey('menu'), outletKey('stock')],
  });

  return { order, outlet, settings, totals, add, setQty, remove, fire, voidSent, cancel, setPax, shift, merge, bill, rediscount, reopen };
}

/** Counter mode is the same Order screen with no table: one code path, two workflows. Shared by Counter, Tables, the palette and shortcuts. */
export function useNewTakeaway() {
  const router = useRouter();
  const act = useAction((id: string, key) =>
    api<{ id: string }>('POST', outletPath('/orders'), { body: { id, channel: 'takeaway' }, key }).then((r) => ('id' in r ? r : { id })),
  {
    optimistic: (c, id) => seedOrder(c, id, { channel: 'takeaway' }),
    onSuccess: (o) => router.push(`/order/${o.id}`),
  });
  return { ...act, mutate: () => act.mutate(uuidv7()) };
}
