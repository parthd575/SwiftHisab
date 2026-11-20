import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { computeInvoice, financialYear, formatInvoiceNumber, uuidv7, type DocumentType } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { resolveApprover } from '../../lib/approval.ts';
import { nextCounter } from '../../lib/counters.ts';
import { withTenant, type Trx } from '../../lib/db.ts';
import { conflict, unprocessable } from '../../lib/errors.ts';
import { Approval, OutletIdParams, OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess, requireRole, type OutletRow } from '../../plugins/auth.ts';
import { lockOrder, orderDetail, recordEvent, setTableStatus, toTaxLines } from '../orders/service.ts';
import { moveStock, trackedLines } from '../stock/service.ts';
import { assertBilled, invoiceForOrder, mustGetInvoice, paidPaise, settleOrder } from './service.ts';

const Gstin = Type.String({ pattern: '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$' });
const Discount = Type.Union([
  Type.Object({ type: Type.Literal('percent'), bps: Type.Integer({ minimum: 1, maximum: 10000 }) }),
  Type.Object({ type: Type.Literal('amount'), paise: Type.Integer({ minimum: 1 }) }),
]);

async function allocateNumber(trx: Trx, outlet: OutletRow, doc: DocumentType, at: Date) {
  const fy = financialYear(at, outlet.timezone);
  const seq = await nextCounter(trx, outlet.tenantId, outlet.id, `inv:${doc}:${fy}`);
  return { fy, seq, number: formatInvoiceNumber(doc, outlet.invoicePrefix, fy, seq) };
}

export const billingRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const guard = [outletAccess];
  const cashier = [outletAccess, requireRole('cashier')];
  const manager = [outletAccess, requireRole('manager')];
  const orders = '/outlets/:outletId/orders/:orderId';
  const tag = ['billing'];

  // ------------------------------------------------------------ invoice
  app.post(`${orders}/invoice`, {
    preHandler: guard,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({
      discount: Type.Optional(Discount), waiveServiceCharge: Type.Optional(Type.Boolean()),
      customer: Type.Optional(Type.Object({ name: Type.Optional(Type.String({ maxLength: 100 })), phone: Type.Optional(Type.String({ pattern: '^[0-9+]{8,15}$' })), gstin: Type.Optional(Gstin) })),
      approval: Type.Optional(Approval),
    }) },
  }, async (req, reply) => {
    const outlet = req.outlet;
    const invoice = await withTenant(req.auth.tenantId, async (trx) => {
      const order = await lockOrder(trx, outlet.id, req.params.orderId);
      const existing = await invoiceForOrder(trx, order.id);
      if (existing) return existing; // idempotent: one invoice per order
      if (order.status !== 'open') throw conflict('order_not_open', `Order is ${order.status}`);

      const items = await trx.selectFrom('orderItems').selectAll().where('orderId', '=', order.id).orderBy('createdAt').execute();
      const lines = toTaxLines(items);
      if (!lines.length) throw unprocessable('empty_order', 'Cannot bill an order with no active items');

      const approverId = req.body.discount ? await resolveApprover(trx, req.auth, req.body.approval) : null;
      const scBps = outlet.serviceChargeEnabled && !req.body.waiveServiceCharge ? outlet.serviceChargeBps : 0;
      const calc = computeInvoice({
        lines, pricesIncludeTax: outlet.pricesIncludeTax, taxMode: outlet.taxMode, serviceChargeBps: scBps, roundOff: outlet.roundOff,
        discount: req.body.discount ? (req.body.discount.type === 'percent' ? { type: 'percent', bps: req.body.discount.bps } : { type: 'amount', paise: req.body.discount.paise }) : null,
      });
      const doc: DocumentType = outlet.taxMode === 'composition' ? 'bill_of_supply' : 'tax_invoice';
      const issuedAt = new Date();
      const { fy, seq, number } = await allocateNumber(trx, outlet, doc, issuedAt);
      const mods = new Map(items.map((i) => [i.id, i]));
      const inv = await trx.insertInto('invoices').values({
        id: uuidv7(), tenantId: req.auth.tenantId, outletId: outlet.id, orderId: order.id, documentType: doc, series: doc, fy, seq, number,
        originalInvoiceId: null, pricesIncludeTax: outlet.pricesIncludeTax, grossPaise: calc.grossPaise, discountPaise: calc.discountPaise,
        serviceChargePaise: calc.serviceChargePaise, taxablePaise: calc.taxablePaise, cgstPaise: calc.cgstPaise, sgstPaise: calc.sgstPaise,
        roundOffPaise: calc.roundOffPaise, totalPaise: calc.totalPaise, customer: JSON.stringify(req.body.customer ?? {}),
        seller: JSON.stringify({ name: outlet.name, address: outlet.address, phone: outlet.phone, gstin: outlet.gstin, fssaiNumber: outlet.fssaiNumber, stateCode: outlet.stateCode }),
        lines: JSON.stringify(calc.lines.map((l) => ({ ...l, unit: mods.get(l.id)?.unit ?? 'pc', modifiers: mods.get(l.id)?.modifiers ?? [], vegType: mods.get(l.id)?.vegType }))),
        taxBreakup: JSON.stringify({ slabs: calc.slabs, serviceChargeBps: scBps }), reason: null, issuedBy: req.auth.userId, issuedAt,
      }).returningAll().executeTakeFirstOrThrow();

      await trx.updateTable('orders').set({ status: 'billed' }).where('id', '=', order.id).execute();
      await setTableStatus(trx, order.tableId, 'bill_printed');
      // Selling takes tracked products out of stock (negative is allowed: shops rarely keep counts perfect).
      for (const l of await trackedLines(trx, order.id)) await moveStock(trx, { tenantId: req.auth.tenantId, outletId: outlet.id, itemId: l.itemId, kind: 'sale', qtyDelta: -l.qty, orderId: order.id, note: number, userId: req.auth.userId });
      await recordEvent(trx, order, 'invoice_issued', req.auth.userId, { invoiceId: inv.id, number });
      await audit(trx, { tenantId: req.auth.tenantId, outletId: outlet.id, actorId: req.auth.userId, approverId, action: 'invoice.issued', entityType: 'invoice', entityId: inv.id,
        data: { number, totalPaise: calc.totalPaise, discountPaise: calc.discountPaise } });
      if (calc.totalPaise === 0) await settleOrder(trx, { ...order, status: 'billed' }, req.auth.userId);
      return inv;
    });
    return reply.code(201).send(invoice);
  });

  // ------------------------------------------------------------ payments
  app.post(`${orders}/payments`, {
    preHandler: cashier,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({
      id: Type.Optional(Uuid), method: Type.Union(['cash', 'upi', 'card', 'other', 'credit'].map((m) => Type.Literal(m))),
      amountPaise: Type.Integer({ minimum: 1 }), tenderedPaise: Type.Optional(Type.Integer({ minimum: 1 })),
      reference: Type.Optional(Type.String({ maxLength: 100 })),
    }) },
  }, async (req, reply) => {
    const b = req.body;
    const out = await withTenant(req.auth.tenantId, async (trx) => {
      const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
      assertBilled(order);
      const invoice = (await invoiceForOrder(trx, order.id))!;
      const paid = await paidPaise(trx, order.id);
      const remaining = invoice.totalPaise - paid;
      if (b.amountPaise > remaining) throw unprocessable('overpayment', `Amount exceeds the balance of ${remaining} paise`);
      if (b.tenderedPaise !== undefined && (b.method !== 'cash' || b.tenderedPaise < b.amountPaise)) {
        throw unprocessable('invalid_tender', 'tenderedPaise applies to cash and must cover the amount');
      }
      // Credit sale (khata): the amount goes onto the customer's account instead of the till.
      if (b.method === 'credit') {
        if (!order.customerId) throw unprocessable('customer_required', 'Choose a customer to put this sale on credit');
        await trx.insertInto('ledgerEntries').values({
          id: uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, customerId: order.customerId, kind: 'sale_credit', amountPaise: b.amountPaise,
          orderId: order.id, method: 'credit', note: invoice.number, createdBy: req.auth.userId,
        }).execute();
      }
      const payment = await trx.insertInto('payments').values({
        id: b.id ?? uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, orderId: order.id, invoiceId: invoice.id, kind: 'payment',
        method: b.method, amountPaise: b.amountPaise, tenderedPaise: b.tenderedPaise ?? null, status: 'captured', provider: null, providerRef: null,
        payload: b.reference ? JSON.stringify({ reference: b.reference }) : null, createdBy: req.auth.userId, capturedAt: new Date(),
      }).returningAll().executeTakeFirstOrThrow();
      const balance = remaining - b.amountPaise;
      if (balance === 0) await settleOrder(trx, order, req.auth.userId);
      return { payment, balancePaise: balance, settled: balance === 0, changePaise: b.tenderedPaise ? b.tenderedPaise - b.amountPaise : 0 };
    });
    return reply.code(201).send(out);
  });

  app.post(`${orders}/payments/upi-qr`, {
    preHandler: cashier,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({ amountPaise: Type.Optional(Type.Integer({ minimum: 1 })) }) },
  }, async (req, reply) => {
    const out = await withTenant(req.auth.tenantId, async (trx) => {
      const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
      assertBilled(order);
      if (!req.outlet.upiVpa) throw unprocessable('upi_not_configured', 'Set the outlet UPI VPA first');
      const invoice = (await invoiceForOrder(trx, order.id))!;
      const remaining = invoice.totalPaise - (await paidPaise(trx, order.id));
      const amount = req.body.amountPaise ?? remaining;
      if (amount > remaining || amount <= 0) throw unprocessable('invalid_amount', `Amount must be between 1 and ${remaining} paise`);
      const id = uuidv7();
      // A fresh single-use reference per attempt; older pending attempts are expired to avoid double credit.
      await trx.updateTable('payments').set({ status: 'failed' }).where('orderId', '=', order.id).where('status', '=', 'pending').where('provider', '=', 'upi_intent').execute();
      await trx.insertInto('payments').values({
        id, tenantId: req.auth.tenantId, outletId: req.outlet.id, orderId: order.id, invoiceId: invoice.id, kind: 'payment', method: 'upi', amountPaise: amount,
        tenderedPaise: null, status: 'pending', provider: 'upi_intent', providerRef: null, payload: null, createdBy: req.auth.userId, capturedAt: null,
      }).execute();
      const q = new URLSearchParams({ pa: req.outlet.upiVpa, pn: req.outlet.name, am: (amount / 100).toFixed(2), cu: 'INR', tn: `Bill ${invoice.number}`, tr: id.replaceAll('-', '') });
      return { paymentId: id, amountPaise: amount, upiIntent: `upi://pay?${q.toString().replaceAll('+', '%20')}`, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() };
    });
    return reply.code(201).send(out);
  });

  // Fallback when the gateway webhook is delayed: a manager confirms the money arrived.
  app.post(`${orders}/payments/:paymentId/mark-paid`, {
    preHandler: guard,
    schema: { tags: tag, params: Type.Object({ outletId: Uuid, orderId: Uuid, paymentId: Uuid }), body: Type.Object({ reason: Type.String({ minLength: 3 }), approval: Type.Optional(Approval) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
    assertBilled(order);
    const approverId = await resolveApprover(trx, req.auth, req.body.approval);
    const p = await trx.selectFrom('payments').selectAll().where('id', '=', req.params.paymentId).where('orderId', '=', order.id).forUpdate().executeTakeFirst();
    if (!p || p.status !== 'pending') throw conflict('not_pending', 'Payment is not pending');
    const invoice = (await invoiceForOrder(trx, order.id))!;
    const remaining = invoice.totalPaise - (await paidPaise(trx, order.id));
    if (p.amountPaise > remaining) throw unprocessable('overpayment', 'Order is already covered by other payments');
    const row = await trx.updateTable('payments').set({ status: 'captured', provider: 'manual', capturedAt: new Date() }).where('id', '=', p.id).returningAll().executeTakeFirstOrThrow();
    await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, approverId, action: 'payment.manually_confirmed', entityType: 'payment', entityId: p.id, data: { amountPaise: p.amountPaise, reason: req.body.reason } });
    if (remaining - p.amountPaise === 0) await settleOrder(trx, order, req.auth.userId);
    return row;
  }));

  // ------------------------------------------------------------ invoices
  app.get('/outlets/:outletId/invoices', {
    preHandler: guard,
    schema: { tags: tag, params: OutletParams, querystring: Type.Object({
      from: Type.Optional(Type.String({ format: 'date' })), to: Type.Optional(Type.String({ format: 'date' })),
      type: Type.Optional(Type.Union(['tax_invoice', 'bill_of_supply', 'credit_note'].map((t) => Type.Literal(t)))),
      limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 500, default: 100 })),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    let q = trx.selectFrom('invoices').select(['id', 'orderId', 'documentType', 'number', 'totalPaise', 'taxablePaise', 'cgstPaise', 'sgstPaise', 'issuedAt', 'originalInvoiceId'])
      .where('outletId', '=', req.outlet.id).orderBy('issuedAt', 'desc').limit(req.query.limit ?? 100);
    const day = sql<string>`(issued_at at time zone ${req.outlet.timezone})::date`;
    if (req.query.from) q = q.where(day, '>=', sql<string>`${req.query.from}::date`);
    if (req.query.to) q = q.where(day, '<=', sql<string>`${req.query.to}::date`);
    if (req.query.type) q = q.where('documentType', '=', req.query.type);
    return q.execute();
  }));

  app.get('/outlets/:outletId/invoices/:invoiceId', { preHandler: guard, schema: { tags: tag, params: OutletIdParams('invoiceId') } }, async (req) =>
    withTenant(req.auth.tenantId, (trx) => mustGetInvoice(trx, req.outlet.id, req.params.invoiceId)));

  // The first print is the original and is logged quietly; every later copy is a reprint (a classic leakage vector): allowed, counted, watermarked and audited as an exception.
  app.post('/outlets/:outletId/invoices/:invoiceId/reprint', { preHandler: guard, schema: { tags: tag, params: OutletIdParams('invoiceId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const invoice = await mustGetInvoice(trx, req.outlet.id, req.params.invoiceId);
      const prior = await trx.selectFrom('auditLog').select('id').where('action', 'in', ['invoice.printed', 'invoice.reprinted']).where('entityId', '=', invoice.id).execute();
      const copyNumber = prior.length + 1;
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: copyNumber === 1 ? 'invoice.printed' : 'invoice.reprinted', entityType: 'invoice', entityId: invoice.id, data: { number: invoice.number, copyNumber } });
      return { invoice, copyNumber, watermark: copyNumber > 1 ? 'DUPLICATE' : null };
    }));

  app.post('/outlets/:outletId/invoices/:invoiceId/credit-note', {
    preHandler: guard,
    schema: { tags: tag, params: OutletIdParams('invoiceId'), body: Type.Object({ reason: Type.String({ minLength: 3, maxLength: 200 }), approval: Type.Optional(Approval) }) },
  }, async (req, reply) => {
    const outlet = req.outlet;
    const note = await withTenant(req.auth.tenantId, async (trx) => {
      const original = await mustGetInvoice(trx, outlet.id, req.params.invoiceId);
      if (original.documentType === 'credit_note') throw unprocessable('invalid_target', 'A credit note cannot be credited');
      const order = await lockOrder(trx, outlet.id, original.orderId);
      const already = await trx.selectFrom('invoices').select('id').where('originalInvoiceId', '=', original.id).executeTakeFirst();
      if (already) throw conflict('already_credited', 'This invoice already has a credit note');
      const approverId = await resolveApprover(trx, req.auth, req.body.approval);

      const issuedAt = new Date();
      const { fy, seq, number } = await allocateNumber(trx, outlet, 'credit_note', issuedAt);
      const cn = await trx.insertInto('invoices').values({
        id: uuidv7(), tenantId: req.auth.tenantId, outletId: outlet.id, orderId: order.id, documentType: 'credit_note', series: 'credit_note', fy, seq, number,
        originalInvoiceId: original.id, pricesIncludeTax: original.pricesIncludeTax, grossPaise: original.grossPaise, discountPaise: original.discountPaise,
        serviceChargePaise: original.serviceChargePaise, taxablePaise: original.taxablePaise, cgstPaise: original.cgstPaise, sgstPaise: original.sgstPaise,
        roundOffPaise: original.roundOffPaise, totalPaise: original.totalPaise, customer: JSON.stringify(original.customer), seller: JSON.stringify(original.seller),
        lines: JSON.stringify(original.lines), taxBreakup: JSON.stringify(original.taxBreakup), reason: req.body.reason, issuedBy: req.auth.userId, issuedAt,
      }).returningAll().executeTakeFirstOrThrow();

      // Refund every captured payment so cash/UPI reconciliation stays truthful.
      const captured = await trx.selectFrom('payments').selectAll().where('orderId', '=', order.id).where('kind', '=', 'payment').where('status', '=', 'captured').execute();
      for (const p of captured) {
        if (p.method === 'credit' && order.customerId) {
          await trx.insertInto('ledgerEntries').values({
            id: uuidv7(), tenantId: req.auth.tenantId, outletId: outlet.id, customerId: order.customerId, kind: 'credit_reversal', amountPaise: -p.amountPaise,
            orderId: order.id, method: 'credit', note: number, createdBy: req.auth.userId,
          }).execute();
        }
        await trx.insertInto('payments').values({
          id: uuidv7(), tenantId: req.auth.tenantId, outletId: outlet.id, orderId: order.id, invoiceId: cn.id, kind: 'refund', method: p.method,
          amountPaise: p.amountPaise, tenderedPaise: null, status: 'captured', provider: null, providerRef: null,
          payload: JSON.stringify({ refundOf: p.id }), createdBy: req.auth.userId, capturedAt: issuedAt,
        }).execute();
      }
      await trx.updateTable('orders').set({ status: 'cancelled', closedAt: order.closedAt ?? issuedAt }).where('id', '=', order.id).execute();
      for (const l of await trackedLines(trx, order.id)) await moveStock(trx, { tenantId: req.auth.tenantId, outletId: outlet.id, itemId: l.itemId, kind: 'return', qtyDelta: l.qty, orderId: order.id, note: number, userId: req.auth.userId });
      if (order.status === 'billed') await setTableStatus(trx, order.tableId, 'vacant');
      await recordEvent(trx, order, 'credit_note_issued', req.auth.userId, { creditNoteId: cn.id, original: original.number });
      await audit(trx, { tenantId: req.auth.tenantId, outletId: outlet.id, actorId: req.auth.userId, approverId, action: 'invoice.credit_note_issued', entityType: 'invoice', entityId: cn.id,
        data: { number, original: original.number, totalPaise: cn.totalPaise, reason: req.body.reason } });
      return cn;
    });
    return reply.code(201).send(note);
  });

  // Convenience: full order + invoice + payments for the billing screen.
  app.get(`${orders}/bill`, { preHandler: guard, schema: { tags: tag, params: OutletIdParams('orderId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const detail = await orderDetail(trx, req.outlet, req.params.orderId);
      const invoice = await invoiceForOrder(trx, req.params.orderId);
      const paid = await paidPaise(trx, req.params.orderId);
      return { order: detail, invoice: invoice ?? null, paidPaise: paid, balancePaise: invoice ? invoice.totalPaise - paid : null };
    }));
};
