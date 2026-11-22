import { computeInvoice, orderLines, uuidv7 } from '@pos/shared';
import type { Selectable } from 'kysely';
import type { Trx } from '../../lib/db.ts';
import type { OrdersTable } from '../../lib/db-types.ts';
import { conflict, notFound } from '../../lib/errors.ts';
import { balanceOf } from '../customers/routes.ts';
import type { OutletRow } from '../../plugins/auth.ts';

export type OrderRow = Selectable<OrdersTable>;

export async function lockOrder(trx: Trx, outletId: string, orderId: string): Promise<OrderRow> {
  const o = await trx.selectFrom('orders').selectAll().where('id', '=', orderId).where('outletId', '=', outletId).forUpdate().executeTakeFirst();
  if (!o) throw notFound('Order');
  return o;
}

export function assertOpen(o: OrderRow): void {
  if (o.status !== 'open') throw conflict('order_not_open', `Order is ${o.status}; only open orders can be changed`);
}

export async function recordEvent(
  trx: Trx, o: Pick<OrderRow, 'id' | 'tenantId' | 'outletId'>, type: string, actorId: string, payload: Record<string, unknown> = {},
): Promise<void> {
  await trx.insertInto('orderEvents').values({
    id: uuidv7(), tenantId: o.tenantId, outletId: o.outletId, orderId: o.id, type, actorId, deviceId: null,
    payload: JSON.stringify(payload),
  }).execute();
}

export async function setTableStatus(trx: Trx, tableId: string | null, status: 'vacant' | 'occupied' | 'bill_printed' | 'cleaning'): Promise<void> {
  if (!tableId) return;
  await trx.updateTable('diningTables').set({ status, statusChangedAt: new Date() }).where('id', '=', tableId).execute();
}

export const toTaxLines = orderLines;

export async function orderDetail(trx: Trx, outlet: OutletRow, orderId: string) {
  const order = await trx.selectFrom('orders').selectAll().where('id', '=', orderId).where('outletId', '=', outlet.id).executeTakeFirst();
  if (!order) throw notFound('Order');
  const [items, kots, invoices, payments, table] = await Promise.all([
    trx.selectFrom('orderItems').selectAll().where('orderId', '=', orderId).orderBy('createdAt').execute(),
    trx.selectFrom('kots').selectAll().where('orderId', '=', orderId).orderBy('createdAt').execute(),
    trx.selectFrom('invoices').select(['id', 'documentType', 'number', 'totalPaise', 'discountPaise', 'taxablePaise', 'cgstPaise', 'sgstPaise', 'issuedAt', 'originalInvoiceId']).where('orderId', '=', orderId).orderBy('issuedAt').execute(),
    trx.selectFrom('payments').selectAll().where('orderId', '=', orderId).orderBy('createdAt').execute(),
    order.tableId ? trx.selectFrom('diningTables').select(['id', 'name']).where('id', '=', order.tableId).executeTakeFirst() : Promise.resolve(undefined),
  ]);
  const customerRow = order.customerId ? await trx.selectFrom('customers').select(['id', 'name', 'phone']).where('id', '=', order.customerId).executeTakeFirst() : undefined;
  const customer = customerRow ? { ...customerRow, balancePaise: await balanceOf(trx, customerRow.id) } : null;
  const est = computeInvoice({
    lines: toTaxLines(items), pricesIncludeTax: outlet.pricesIncludeTax, taxMode: outlet.taxMode,
    serviceChargeBps: outlet.serviceChargeEnabled ? outlet.serviceChargeBps : 0, roundOff: outlet.roundOff,
  });
  return {
    ...order, table: table ?? null, customer, items, kots, invoices, payments,
    estimate: { grossPaise: est.grossPaise, serviceChargePaise: est.serviceChargePaise, taxPaise: est.cgstPaise + est.sgstPaise, totalPaise: est.totalPaise },
  };
}
