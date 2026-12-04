import { sql, type Selectable } from 'kysely';
import { computeInvoice, financialYear, formatInvoiceNumber, uuidv7, type DocumentType } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { nextCounter } from '../../lib/counters.ts';
import type { Trx } from '../../lib/db.ts';
import type { InvoicesTable } from '../../lib/db-types.ts';
import { conflict, notFound, unprocessable } from '../../lib/errors.ts';
import type { OutletRow } from '../../plugins/auth.ts';
import { recordEvent, setTableStatus, toTaxLines, type OrderRow } from '../orders/service.ts';
import { moveStock, trackedLines } from '../stock/service.ts';

export type InvoiceRow = Selectable<InvoicesTable>;
export type DiscountInput = { type: 'percent'; bps: number } | { type: 'amount'; paise: number };

/** The bill that currently counts for an order: the latest one that has not been cancelled by a credit note (or, if every one was, the latest). */
/** The order's current bill: issued and not cancelled by a credit note. None while a reopened bill is being edited. */
export async function liveInvoiceForOrder(trx: Trx, orderId: string) {
  return trx.selectFrom('invoices').selectAll().where('orderId', '=', orderId).where('documentType', '!=', 'credit_note')
    .where(sql<boolean>`not exists (select 1 from invoices c where c.original_invoice_id = invoices.id and c.document_type = 'credit_note')`).orderBy('issuedAt', 'desc').executeTakeFirst();
}

/** The current bill, or (for a cancelled or reopened order) the last one issued. */
export async function invoiceForOrder(trx: Trx, orderId: string) {
  return (await liveInvoiceForOrder(trx, orderId))
    ?? trx.selectFrom('invoices').selectAll().where('orderId', '=', orderId).where('documentType', '!=', 'credit_note').orderBy('issuedAt', 'desc').executeTakeFirst();
}

async function allocateNumber(trx: Trx, outlet: OutletRow, doc: DocumentType, at: Date) {
  const fy = financialYear(at, outlet.timezone);
  const seq = await nextCounter(trx, outlet.tenantId, outlet.id, `inv:${doc}:${fy}`);
  return { fy, seq, number: formatInvoiceNumber(doc, outlet.invoicePrefix, fy, seq) };
}

/** Issues the tax invoice (or bill of supply) for an open order: numbers it, takes stock out, marks the order billed. `replaces` links a re-issued bill to the one it supersedes. */
export async function issueInvoice(trx: Trx, a: {
  tenantId: string; outlet: OutletRow; order: OrderRow; userId: string; approverId: string | null; discount?: DiscountInput | null;
  waiveServiceCharge?: boolean; serviceChargeBps?: number; customer?: object; replaces?: string;
}): Promise<InvoiceRow> {
  const { outlet, order } = a;
  const items = await trx.selectFrom('orderItems').selectAll().where('orderId', '=', order.id).orderBy('createdAt').execute();
  // A re-issued bill (reopened to change items) keeps the payments already taken: they count towards the new total.
  const paid = await paidPaise(trx, order.id);
  const lines = toTaxLines(items);
  if (!lines.length) throw unprocessable('empty_order', 'Cannot bill an order with no active items');
  const scBps = a.serviceChargeBps ?? (outlet.serviceChargeEnabled && !a.waiveServiceCharge ? outlet.serviceChargeBps : 0);
  const calc = computeInvoice({
    lines, pricesIncludeTax: outlet.pricesIncludeTax, taxMode: outlet.taxMode, serviceChargeBps: scBps, roundOff: outlet.roundOff,
    discount: a.discount ? (a.discount.type === 'percent' ? { type: 'percent', bps: a.discount.bps } : { type: 'amount', paise: a.discount.paise }) : null,
  });
  if (paid > calc.totalPaise) throw conflict('paid_exceeds_total', `Payments of ${paid} paise were already taken, more than the new bill of ${calc.totalPaise} paise. Add items back, or cancel the bill to refund.`);
  const doc: DocumentType = outlet.taxMode === 'composition' ? 'bill_of_supply' : 'tax_invoice';
  const issuedAt = new Date();
  const { fy, seq, number } = await allocateNumber(trx, outlet, doc, issuedAt);
  const mods = new Map(items.map((i) => [i.id, i]));
  const inv = await trx.insertInto('invoices').values({
    id: uuidv7(), tenantId: a.tenantId, outletId: outlet.id, orderId: order.id, documentType: doc, series: doc, fy, seq, number,
    originalInvoiceId: null, replacesInvoiceId: a.replaces ?? null, pricesIncludeTax: outlet.pricesIncludeTax, grossPaise: calc.grossPaise, discountPaise: calc.discountPaise,
    serviceChargePaise: calc.serviceChargePaise, taxablePaise: calc.taxablePaise, cgstPaise: calc.cgstPaise, sgstPaise: calc.sgstPaise,
    roundOffPaise: calc.roundOffPaise, totalPaise: calc.totalPaise, customer: JSON.stringify(a.customer ?? {}),
    seller: JSON.stringify({ name: outlet.name, address: outlet.address, phone: outlet.phone, gstin: outlet.gstin, fssaiNumber: outlet.fssaiNumber, stateCode: outlet.stateCode }),
    lines: JSON.stringify(calc.lines.map((l) => ({ ...l, unit: mods.get(l.id)?.unit ?? 'pc', modifiers: mods.get(l.id)?.modifiers ?? [], vegType: mods.get(l.id)?.vegType }))),
    taxBreakup: JSON.stringify({ slabs: calc.slabs, serviceChargeBps: scBps }), reason: null, issuedBy: a.userId, issuedAt,
  }).returningAll().executeTakeFirstOrThrow();

  await trx.updateTable('orders').set({ status: 'billed' }).where('id', '=', order.id).execute();
  await setTableStatus(trx, order.tableId, 'bill_printed');
  // Selling takes tracked products out of stock (negative is allowed: shops rarely keep counts perfect).
  for (const l of await trackedLines(trx, order.id)) await moveStock(trx, { tenantId: a.tenantId, outletId: outlet.id, itemId: l.itemId, kind: 'sale', qtyDelta: -l.qty, orderId: order.id, note: number, userId: a.userId });
  await recordEvent(trx, order, 'invoice_issued', a.userId, { invoiceId: inv.id, number });
  await audit(trx, { tenantId: a.tenantId, outletId: outlet.id, actorId: a.userId, approverId: a.approverId, action: 'invoice.issued', entityType: 'invoice', entityId: inv.id,
    data: { number, totalPaise: calc.totalPaise, discountPaise: calc.discountPaise, ...(a.replaces ? { replaces: a.replaces } : {}) } });
  if (calc.totalPaise === paid) await settleOrder(trx, { ...order, status: 'billed' }, a.userId); // nothing left to collect
  return inv;
}

/**
 * Cancels an invoice with a credit note. Normally the order is cancelled too and any payments refunded. With `rebill` the order
 * stays alive (a replacement bill follows straight away), so nothing is refunded or cancelled; stock goes back and is taken again by the new bill.
 */
export async function issueCreditNote(trx: Trx, a: { tenantId: string; outlet: OutletRow; order: OrderRow; userId: string; approverId: string | null; original: InvoiceRow; reason: string; rebill?: boolean }): Promise<InvoiceRow> {
  const { outlet, order, original } = a;
  const issuedAt = new Date();
  const { fy, seq, number } = await allocateNumber(trx, outlet, 'credit_note', issuedAt);
  const cn = await trx.insertInto('invoices').values({
    id: uuidv7(), tenantId: a.tenantId, outletId: outlet.id, orderId: order.id, documentType: 'credit_note', series: 'credit_note', fy, seq, number,
    originalInvoiceId: original.id, replacesInvoiceId: null, pricesIncludeTax: original.pricesIncludeTax, grossPaise: original.grossPaise, discountPaise: original.discountPaise,
    serviceChargePaise: original.serviceChargePaise, taxablePaise: original.taxablePaise, cgstPaise: original.cgstPaise, sgstPaise: original.sgstPaise,
    roundOffPaise: original.roundOffPaise, totalPaise: original.totalPaise, customer: JSON.stringify(original.customer), seller: JSON.stringify(original.seller),
    lines: JSON.stringify(original.lines), taxBreakup: JSON.stringify(original.taxBreakup), reason: a.reason, issuedBy: a.userId, issuedAt,
  }).returningAll().executeTakeFirstOrThrow();

  if (!a.rebill) {
    // Refund every captured payment so cash/UPI reconciliation stays truthful.
    const captured = await trx.selectFrom('payments').selectAll().where('orderId', '=', order.id).where('kind', '=', 'payment').where('status', '=', 'captured').execute();
    for (const p of captured) {
      if (p.method === 'credit' && order.customerId) {
        await trx.insertInto('ledgerEntries').values({
          id: uuidv7(), tenantId: a.tenantId, outletId: outlet.id, customerId: order.customerId, kind: 'credit_reversal', amountPaise: -p.amountPaise,
          orderId: order.id, method: 'credit', note: number, createdBy: a.userId,
        }).execute();
      }
      await trx.insertInto('payments').values({
        id: uuidv7(), tenantId: a.tenantId, outletId: outlet.id, orderId: order.id, invoiceId: cn.id, kind: 'refund', method: p.method,
        amountPaise: p.amountPaise, tenderedPaise: null, status: 'captured', provider: null, providerRef: null,
        payload: JSON.stringify({ refundOf: p.id }), createdBy: a.userId, capturedAt: issuedAt,
      }).execute();
    }
    await trx.updateTable('orders').set({ status: 'cancelled', closedAt: order.closedAt ?? issuedAt }).where('id', '=', order.id).execute();
  }
  for (const l of await trackedLines(trx, order.id)) await moveStock(trx, { tenantId: a.tenantId, outletId: outlet.id, itemId: l.itemId, kind: 'return', qtyDelta: l.qty, orderId: order.id, note: number, userId: a.userId });
  if (!a.rebill && order.status === 'billed') await setTableStatus(trx, order.tableId, 'vacant');
  await recordEvent(trx, order, 'credit_note_issued', a.userId, { creditNoteId: cn.id, original: original.number });
  await audit(trx, { tenantId: a.tenantId, outletId: outlet.id, actorId: a.userId, approverId: a.approverId, action: 'invoice.credit_note_issued', entityType: 'invoice', entityId: cn.id,
    data: { number, original: original.number, totalPaise: cn.totalPaise, reason: a.reason } });
  return cn;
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
