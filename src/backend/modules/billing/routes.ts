import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { computeInvoice, financialYear, formatInvoiceNumber, uuidv7, type DocumentType } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { resolveApprover } from '../../lib/approval.ts';
import { nextCounter } from '../../lib/counters.ts';
import { withTenant, type Trx } from '../../lib/db.ts';
import { conflict, forbidden, unprocessable } from '../../lib/errors.ts';
import { roleAtLeast } from '@pos/shared';
import { Approval, clean, OutletIdParams, OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess, requireRole, type OutletRow } from '../../plugins/auth.ts';
import { lockOrder, orderDetail, recordEvent, setTableStatus, toTaxLines } from '../orders/service.ts';
import { moveStock, trackedLines } from '../stock/service.ts';
import { assertBilled, invoiceForOrder, issueCreditNote, issueInvoice, liveInvoiceForOrder, mustGetInvoice, paidPaise, settleOrder } from './service.ts';

/** The discount buttons on the bill sheet; any other value is custom. */
const PRESET_BPS = [500, 1000, 1500, 2000];
const Gstin = Type.String({ pattern: '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$' });
const Discount = Type.Union([
  Type.Object({ type: Type.Literal('percent'), bps: Type.Integer({ minimum: 1, maximum: 10000 }) }),
  Type.Object({ type: Type.Literal('amount'), paise: Type.Integer({ minimum: 1 }) }),
]);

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
      const existing = await liveInvoiceForOrder(trx, order.id);
      if (existing) {
        // Asking again for the same bill is harmless (a retry). Asking for a *different* discount is not: the bill is already issued, so say so instead of quietly returning the old one.
        const d = req.body.discount;
        const wanted = !d ? 0 : d.type === 'percent' ? Math.round(existing.grossPaise * d.bps / 10000) : Math.min(d.paise, existing.grossPaise);
        if (wanted !== existing.discountPaise) throw conflict('already_billed', `This order was already billed (${existing.number}) with a discount of ${existing.discountPaise} paise. A bill cannot be changed once issued.`);
        return existing;
      }
      if (order.status !== 'open') throw conflict('order_not_open', `Order is ${order.status}`);

      // The preset percentages (5-20%) can be given by anyone with a manager's approval. Anything else is a custom discount:
      // only managers and owners may give it, and a manager confirms with their own PIN (an owner needs none).
      const d = req.body.discount, custom = !!d && (d.type === 'amount' || !PRESET_BPS.includes(d.bps));
      if (custom && !roleAtLeast(req.auth.role, 'manager')) throw forbidden('custom_discount_forbidden', 'Only a manager or owner can give a custom discount');
      const approverId = d ? await resolveApprover(trx, req.auth, req.body.approval, { confirmSelf: custom }) : null;
      // A reopened bill: the new one replaces the bill its credit note cancelled, and keeps that bill's customer details unless new ones are given.
      const replaced = await invoiceForOrder(trx, order.id);
      // The bill shows the customer linked to the order (name, phone, GSTIN for B2B) unless the request names one.
      const linked = order.customerId ? await trx.selectFrom('customers').select(['name', 'phone', 'gstin']).where('id', '=', order.customerId).executeTakeFirst() : undefined;
      const customer = req.body.customer ?? (linked ? clean({ name: linked.name, phone: linked.phone ?? undefined, gstin: linked.gstin ?? undefined }) : (replaced?.customer as object | undefined));
      return issueInvoice(trx, { tenantId: req.auth.tenantId, outlet, order, userId: req.auth.userId, approverId, discount: req.body.discount, waiveServiceCharge: req.body.waiveServiceCharge,
        customer, replaces: replaced?.id });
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

      return issueCreditNote(trx, { tenantId: req.auth.tenantId, outlet, order, userId: req.auth.userId, approverId, original, reason: req.body.reason });
    });
    return reply.code(201).send(note);
  });

  // Owner only: change the discount on a bill that is already issued but not yet paid. An issued invoice is never edited:
  // the old bill is cancelled with a credit note and a replacement is issued, both numbered and audited.
  app.post(`${orders}/rediscount`, {
    preHandler: [outletAccess, requireRole('owner')],
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({ discount: Type.Optional(Type.Union([Discount, Type.Null()])), reason: Type.String({ minLength: 3, maxLength: 200 }) }) },
  }, async (req, reply) => {
    const outlet = req.outlet, d = req.body.discount ?? null;
    const out = await withTenant(req.auth.tenantId, async (trx) => {
      const order = await lockOrder(trx, outlet.id, req.params.orderId);
      assertBilled(order);
      const current = (await invoiceForOrder(trx, order.id))!;
      if ((await paidPaise(trx, order.id)) > 0) throw conflict('already_paid', 'Payments were already recorded on this bill, so its discount can no longer be changed.');
      const wanted = !d ? 0 : d.type === 'percent' ? Math.round(current.grossPaise * d.bps / 10000) : Math.min(d.paise, current.grossPaise);
      if (wanted === current.discountPaise) return { invoice: current, creditNote: null }; // nothing to change
      const scBps = ((current.taxBreakup as { serviceChargeBps?: number } | null)?.serviceChargeBps) ?? 0;
      const creditNote = await issueCreditNote(trx, { tenantId: req.auth.tenantId, outlet, order, userId: req.auth.userId, approverId: req.auth.userId, original: current, reason: `Discount changed: ${req.body.reason}`, rebill: true });
      const invoice = await issueInvoice(trx, { tenantId: req.auth.tenantId, outlet, order, userId: req.auth.userId, approverId: req.auth.userId, discount: d, serviceChargeBps: scBps, customer: current.customer as object, replaces: current.id });
      await audit(trx, { tenantId: req.auth.tenantId, outletId: outlet.id, actorId: req.auth.userId, approverId: req.auth.userId, action: 'invoice.discount_changed', entityType: 'invoice', entityId: invoice.id,
        data: { from: current.number, to: invoice.number, discountFromPaise: current.discountPaise, discountToPaise: invoice.discountPaise, reason: req.body.reason } });
      return { invoice, creditNote };
    });
    return reply.code(201).send(out);
  });

  // Admin or manager: an issued bill that is not fully paid goes back to being edited (add or change items). The invoice itself is never
  // changed: it is cancelled with a credit note (stock goes back, payments stay on the order) and the next Charge issues a new bill
  // that replaces it, with the payments already taken counting towards it. No PIN: these roles are trusted with it, and it is audited.
  app.post(`${orders}/reopen`, {
    preHandler: manager,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({ reason: Type.Optional(Type.String({ maxLength: 200 })) }) },
  }, async (req) => {
    const outlet = req.outlet;
    return withTenant(req.auth.tenantId, async (trx) => {
      const order = await lockOrder(trx, outlet.id, req.params.orderId);
      if (order.status === 'open') return orderDetail(trx, outlet, order.id); // a retry of a reopen that already went through
      assertBilled(order);
      const current = await liveInvoiceForOrder(trx, order.id);
      if (!current) throw conflict('order_not_billed', 'This order has no bill to edit');
      const reason = req.body.reason?.trim() || 'Bill reopened to change items';
      const creditNote = await issueCreditNote(trx, { tenantId: req.auth.tenantId, outlet, order, userId: req.auth.userId, approverId: null, original: current, reason, rebill: true });
      await trx.updateTable('orders').set({ status: 'open' }).where('id', '=', order.id).execute();
      await setTableStatus(trx, order.tableId, 'occupied');
      const paid = await paidPaise(trx, order.id);
      await recordEvent(trx, order, 'order_reopened', req.auth.userId, { invoice: current.number, creditNote: creditNote.number, paidPaise: paid });
      await audit(trx, { tenantId: req.auth.tenantId, outletId: outlet.id, actorId: req.auth.userId, approverId: null, action: 'invoice.reopened', entityType: 'invoice', entityId: current.id,
        data: { number: current.number, creditNote: creditNote.number, totalPaise: current.totalPaise, paidPaise: paid, reason } });
      return orderDetail(trx, outlet, order.id);
    });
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
