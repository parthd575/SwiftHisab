import type { Trx } from '../../lib/db.ts';
import { conflict, notFound } from '../../lib/errors.ts';
import { recordEvent, setTableStatus, type OrderRow } from '../orders/service.ts';

export async function invoiceForOrder(trx: Trx, orderId: string) {
  return trx.selectFrom('invoices').selectAll().where('orderId', '=', orderId).where('documentType', '!=', 'credit_note').executeTakeFirst();
}

/** Net captured money for an order: captured payments minus captured refunds. */
export async function paidPaise(trx: Trx, orderId: string): Promise<number> {
  const rows = await trx.selectFrom('payments').select(['kind', 'amountPaise']).where('orderId', '=', orderId).where('status', '=', 'captured').execute();
  return rows.reduce((a, p) => a + (p.kind === 'payment' ? p.amountPaise : -p.amountPaise), 0);
}

export async function settleOrder(trx: Trx, order: OrderRow, actorId: string): Promise<void> {
  await trx.updateTable('orders').set({ status: 'settled', closedAt: new Date() }).where('id', '=', order.id).execute();
  await setTableStatus(trx, order.tableId, 'cleaning');
  await trx.updateTable('jobCards').set({ status: 'delivered', updatedAt: new Date() }).where('orderId', '=', order.id).execute(); // a paid job is a delivered job
  await recordEvent(trx, order, 'order_settled', actorId);
}

export async function mustGetInvoice(trx: Trx, outletId: string, invoiceId: string) {
  const inv = await trx.selectFrom('invoices').selectAll().where('id', '=', invoiceId).where('outletId', '=', outletId).executeTakeFirst();
  if (!inv) throw notFound('Invoice');
  return inv;
}

export function assertBilled(order: OrderRow): void {
  if (order.status !== 'billed') throw conflict('order_not_billed', `Order is ${order.status}; generate the invoice first`);
}
