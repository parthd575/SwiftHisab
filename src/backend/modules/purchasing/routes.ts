import { Type } from '@sinclair/typebox';
import { sql } from 'kysely';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { uuidv7 } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { nextCounter } from '../../lib/counters.ts';
import { withTenant, type Trx } from '../../lib/db.ts';
import { conflict, notFound, unprocessable } from '../../lib/errors.ts';
import { OutletIdParams, OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';
import { assertQty, moveStock } from '../stock/service.ts';

/**
 * Vendor order management: orders placed with a vendor, goods received against them (stock moves), the vendor's bill for
 * each receipt, and payments made. Receipts and payments are append-only: a mistake is corrected by a new entry, not an edit.
 */
const Date10 = Type.String({ format: 'date' });
const Qty = Type.Number({ minimum: 0.001, maximum: 99999 });
const Paise = Type.Integer({ minimum: 0, maximum: 100_000_000 });
const Method = Type.Union(['cash', 'upi', 'card', 'bank', 'other'].map((m) => Type.Literal(m)));
const lineValue = (qty: number, costPaise: number) => Math.round(qty * costPaise);

export const purchasingRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const read = [outletAccess, requireRole('cashier')], write = [outletAccess, requireRole('manager')];
  const base = '/outlets/:outletId';
  const tag = ['purchasing'];

  async function mustVendor(trx: Trx, id: string) {
    const v = await trx.selectFrom('vendors').select(['id', 'name', 'phone']).where('id', '=', id).where('archivedAt', 'is', null).executeTakeFirst();
    if (!v) throw notFound('Vendor');
    return v;
  }
  /** Items must belong to this outlet; returns them keyed by id. */
  async function itemsById(trx: Trx, outletId: string, ids: string[]) {
    const rows = await trx.selectFrom('menuItems').select(['id', 'name', 'unit', 'purchasePricePaise', 'kind']).where('id', 'in', [...new Set(ids)]).where('outletId', '=', outletId).where('archivedAt', 'is', null).execute();
    const map = new Map(rows.map((r) => [r.id, r]));
    for (const id of ids) if (!map.has(id)) throw unprocessable('item_not_found', 'One or more items do not exist');
    return map;
  }
  async function lockPo(trx: Trx, outletId: string, id: string) {
    const po = await trx.selectFrom('purchaseOrders').selectAll().where('id', '=', id).where('outletId', '=', outletId).forUpdate().executeTakeFirst();
    if (!po) throw notFound('Purchase order');
    return po;
  }

  // ------------------------------------------------------------ orders
  app.get(`${base}/purchase-orders`, {
    preHandler: read,
    schema: { tags: tag, params: OutletParams, querystring: Type.Object({
      status: Type.Optional(Type.String({ maxLength: 80 })), vendorId: Type.Optional(Uuid), q: Type.Optional(Type.String({ maxLength: 60 })),
      from: Type.Optional(Date10), to: Type.Optional(Date10), limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 200 })),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const f = req.query, w = [sql`p.outlet_id = ${req.outlet.id}`];
    if (f.status) w.push(sql`p.status = any(${f.status.split(',')})`);
    if (f.vendorId) w.push(sql`p.vendor_id = ${f.vendorId}`);
    if (f.from) w.push(sql`(p.created_at at time zone ${req.outlet.timezone})::date >= ${f.from}::date`);
    if (f.to) w.push(sql`(p.created_at at time zone ${req.outlet.timezone})::date <= ${f.to}::date`);
    if (f.q) { const s = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`; w.push(sql`(v.name ilike ${s} or p.po_no::text like ${s})`); }
    const r = await sql<any>`
      select p.id, p.po_no, p.status, p.vendor_id, v.name as vendor_name, p.expected_on, p.ordered_at, p.created_at,
        (select count(*) from purchase_order_lines l where l.po_id = p.id)::int as lines,
        (select coalesce(sum(round(l.qty * l.unit_cost_paise)), 0)::int from purchase_order_lines l where l.po_id = p.id) as ordered_paise,
        (select coalesce(sum(least(l.received_qty, l.qty)) / nullif(sum(l.qty), 0), 0)::float8 from purchase_order_lines l where l.po_id = p.id) as received_ratio,
        (p.expected_on is not null and p.expected_on < (now() at time zone ${req.outlet.timezone})::date and p.status in ('ordered', 'partial')) as overdue
      from purchase_orders p join vendors v on v.id = p.vendor_id
      where ${sql.join(w, sql` and `)} order by p.created_at desc limit ${f.limit ?? 100}`.execute(trx);
    return r.rows;
  }));

  const OrderLine = Type.Object({ itemId: Uuid, qty: Qty, unitCostPaise: Paise });
  app.post(`${base}/purchase-orders`, {
    preHandler: write,
    schema: { tags: tag, params: OutletParams, body: Type.Object({
      vendorId: Uuid, expectedOn: Type.Optional(Type.Union([Date10, Type.Null()])), note: Type.Optional(Type.Union([Type.String({ maxLength: 300 }), Type.Null()])),
      place: Type.Optional(Type.Boolean()),   // true: send it now (status ordered); false: keep as a draft
      lines: Type.Array(OrderLine, { minItems: 1, maxItems: 200 }),
    }) },
  }, async (req, reply) => {
    const b = req.body;
    const po = await withTenant(req.auth.tenantId, async (trx) => {
      await mustVendor(trx, b.vendorId);
      const items = await itemsById(trx, req.outlet.id, b.lines.map((l) => l.itemId));
      for (const l of b.lines) assertQty(items.get(l.itemId)!.unit, l.qty, items.get(l.itemId)!.name);
      const id = uuidv7(), poNo = await nextCounter(trx, req.auth.tenantId, req.outlet.id, 'po');
      await trx.insertInto('purchaseOrders').values({
        id, tenantId: req.auth.tenantId, outletId: req.outlet.id, vendorId: b.vendorId, poNo, status: b.place ? 'ordered' : 'draft', expectedOn: b.expectedOn ?? null,
        note: b.note ?? null, orderedAt: b.place ? new Date() : null, closedAt: null, createdBy: req.auth.userId,
      }).execute();
      await trx.insertInto('purchaseOrderLines').values(b.lines.map((l, i) => {
        const it = items.get(l.itemId)!;
        return { id: uuidv7(), tenantId: req.auth.tenantId, poId: id, itemId: l.itemId, name: it.name, unit: it.unit, qty: l.qty, unitCostPaise: l.unitCostPaise, sort: i };
      })).execute();
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: b.place ? 'po.placed' : 'po.drafted', entityType: 'purchase_order', entityId: id, data: { poNo, vendorId: b.vendorId, lines: b.lines.length } });
      return { id, poNo };
    });
    return reply.code(201).send(po);
  });

  app.get(`${base}/purchase-orders/:poId`, { preHandler: read, schema: { tags: tag, params: OutletIdParams('poId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const p = await trx.selectFrom('purchaseOrders as p').innerJoin('vendors as v', 'v.id', 'p.vendorId')
        .select(['p.id', 'p.poNo', 'p.status', 'p.vendorId', 'v.name as vendorName', 'v.phone as vendorPhone', 'p.expectedOn', 'p.note', 'p.orderedAt', 'p.closedAt', 'p.createdAt'])
        .where('p.id', '=', req.params.poId).where('p.outletId', '=', req.outlet.id).executeTakeFirst();
      if (!p) throw notFound('Purchase order');
      const lines = await trx.selectFrom('purchaseOrderLines').selectAll().where('poId', '=', p.id).orderBy('sort').execute();
      const receipts = await trx.selectFrom('purchaseReceipts').selectAll().where('poId', '=', p.id).orderBy('receivedAt').execute();
      const rl = receipts.length ? await trx.selectFrom('purchaseReceiptLines').selectAll().where('receiptId', 'in', receipts.map((r) => r.id)).execute() : [];
      const paid = receipts.length ? await trx.selectFrom('vendorPayments').select(['receiptId', sql<number>`sum(amount_paise)::int`.as('paid')]).where('receiptId', 'in', receipts.map((r) => r.id)).groupBy('receiptId').execute() : [];
      const paidBy = new Map(paid.map((x) => [x.receiptId, x.paid]));
      return {
        ...p,
        lines: lines.map((l) => ({ ...l, remainingQty: Math.max(0, Math.round((l.qty - l.receivedQty) * 1000) / 1000) })),
        orderedPaise: lines.reduce((a, l) => a + lineValue(l.qty, l.unitCostPaise), 0),
        receipts: receipts.map((r) => ({ ...r, paidPaise: paidBy.get(r.id) ?? 0, lines: rl.filter((x) => x.receiptId === r.id) })),
      };
    }));

  // A draft can be reworked freely; once placed, only the delivery date and note change (what was ordered is a record).
  app.patch(`${base}/purchase-orders/:poId`, {
    preHandler: write,
    schema: { tags: tag, params: OutletIdParams('poId'), body: Type.Object({
      expectedOn: Type.Optional(Type.Union([Date10, Type.Null()])), note: Type.Optional(Type.Union([Type.String({ maxLength: 300 }), Type.Null()])),
      lines: Type.Optional(Type.Array(OrderLine, { minItems: 1, maxItems: 200 })),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const po = await lockPo(trx, req.outlet.id, req.params.poId);
    if (po.status === 'cancelled' || po.status === 'received') throw conflict('po_closed', 'This order is closed');
    const b = req.body;
    if (b.lines) {
      if (po.status !== 'draft') throw conflict('po_placed', 'An order that has been placed cannot be changed. Cancel it and make a new one.');
      const items = await itemsById(trx, req.outlet.id, b.lines.map((l) => l.itemId));
      for (const l of b.lines) assertQty(items.get(l.itemId)!.unit, l.qty, items.get(l.itemId)!.name);
      await trx.deleteFrom('purchaseOrderLines').where('poId', '=', po.id).execute();
      await trx.insertInto('purchaseOrderLines').values(b.lines.map((l, i) => {
        const it = items.get(l.itemId)!;
        return { id: uuidv7(), tenantId: req.auth.tenantId, poId: po.id, itemId: l.itemId, name: it.name, unit: it.unit, qty: l.qty, unitCostPaise: l.unitCostPaise, sort: i };
      })).execute();
    }
    await trx.updateTable('purchaseOrders').set({ ...(b.expectedOn !== undefined ? { expectedOn: b.expectedOn } : {}), ...(b.note !== undefined ? { note: b.note } : {}), updatedAt: new Date() }).where('id', '=', po.id).execute();
    return { id: po.id };
  }));

  app.post(`${base}/purchase-orders/:poId/place`, { preHandler: write, schema: { tags: tag, params: OutletIdParams('poId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const po = await lockPo(trx, req.outlet.id, req.params.poId);
      if (po.status !== 'draft') throw conflict('po_not_draft', 'Only a draft can be placed');
      await trx.updateTable('purchaseOrders').set({ status: 'ordered', orderedAt: new Date(), updatedAt: new Date() }).where('id', '=', po.id).execute();
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'po.placed', entityType: 'purchase_order', entityId: po.id, data: { poNo: po.poNo } });
      return { id: po.id, status: 'ordered' };
    }));

  // Cancel: nothing has arrived. Close: some has, and the vendor will not send the rest.
  app.post(`${base}/purchase-orders/:poId/cancel`, { preHandler: write, schema: { tags: tag, params: OutletIdParams('poId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const po = await lockPo(trx, req.outlet.id, req.params.poId);
      if (po.status === 'cancelled' || po.status === 'received') throw conflict('po_closed', 'This order is already closed');
      const got = await trx.selectFrom('purchaseReceipts').select('id').where('poId', '=', po.id).limit(1).executeTakeFirst();
      if (got) throw conflict('po_has_receipts', 'Goods were already received on this order. Close it instead.');
      await trx.updateTable('purchaseOrders').set({ status: 'cancelled', closedAt: new Date(), updatedAt: new Date() }).where('id', '=', po.id).execute();
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'po.cancelled', entityType: 'purchase_order', entityId: po.id, data: { poNo: po.poNo } });
      return { id: po.id, status: 'cancelled' };
    }));

  app.post(`${base}/purchase-orders/:poId/close`, { preHandler: write, schema: { tags: tag, params: OutletIdParams('poId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const po = await lockPo(trx, req.outlet.id, req.params.poId);
      if (po.status !== 'partial') throw conflict('po_not_partial', 'Only an order that has been partly received can be closed short');
      await trx.updateTable('purchaseOrders').set({ status: 'received', closedAt: new Date(), updatedAt: new Date() }).where('id', '=', po.id).execute();
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'po.closed_short', entityType: 'purchase_order', entityId: po.id, data: { poNo: po.poNo } });
      return { id: po.id, status: 'received' };
    }));

  // ------------------------------------------------------------ receiving goods
  // Against an order (poId + poLineId per line) or straight from a vendor (vendorId + itemId per line). Stock moves, the
  // vendor's bill is recorded as money owed, and the order's status follows what has arrived.
  app.post(`${base}/purchase-receipts`, {
    preHandler: write,
    schema: { tags: tag, params: OutletParams, body: Type.Object({
      poId: Type.Optional(Uuid), vendorId: Type.Optional(Uuid), billNo: Type.Optional(Type.String({ maxLength: 40 })), billDate: Type.Optional(Date10),
      billAmountPaise: Type.Optional(Paise), note: Type.Optional(Type.String({ maxLength: 300 })),
      lines: Type.Array(Type.Object({ poLineId: Type.Optional(Uuid), itemId: Type.Optional(Uuid), qty: Qty, unitCostPaise: Type.Optional(Paise) }), { minItems: 1, maxItems: 200 }),
    }) },
  }, async (req, reply) => {
    const b = req.body;
    const out = await withTenant(req.auth.tenantId, async (trx) => {
      const po = b.poId ? await lockPo(trx, req.outlet.id, b.poId) : null;
      if (po && po.status !== 'ordered' && po.status !== 'partial') throw conflict('po_not_open', po.status === 'draft' ? 'Place the order before receiving goods' : 'This order is closed');
      const vendorId = po?.vendorId ?? b.vendorId;
      if (!vendorId) throw unprocessable('vendor_required', 'Choose the vendor');
      if (b.vendorId && po && b.vendorId !== po.vendorId) throw unprocessable('vendor_mismatch', 'That vendor is not on this order');
      await mustVendor(trx, vendorId);

      const poLines = po ? await trx.selectFrom('purchaseOrderLines').selectAll().where('poId', '=', po.id).execute() : [];
      const direct = po ? new Map() : await itemsById(trx, req.outlet.id, b.lines.map((l) => l.itemId ?? ''));
      const resolved = b.lines.map((l) => {
        if (po) {
          const pl = poLines.find((x) => x.id === l.poLineId);
          if (!pl) throw unprocessable('line_not_on_order', 'A received line is not on this order');
          return { poLineId: pl.id, itemId: pl.itemId, name: pl.name, unit: pl.unit, qty: l.qty, cost: l.unitCostPaise ?? pl.unitCostPaise };
        }
        const it = direct.get(l.itemId ?? '');
        if (!it) throw unprocessable('item_required', 'Choose the item for every line');
        return { poLineId: null as string | null, itemId: it.id, name: it.name, unit: it.unit, qty: l.qty, cost: l.unitCostPaise ?? it.purchasePricePaise ?? 0 };
      });
      for (const l of resolved) assertQty(l.unit, l.qty, l.name);

      const receiptId = uuidv7();
      const amount = b.billAmountPaise ?? resolved.reduce((a, l) => a + lineValue(l.qty, l.cost), 0);
      await trx.insertInto('purchaseReceipts').values({
        id: receiptId, tenantId: req.auth.tenantId, outletId: req.outlet.id, poId: po?.id ?? null, vendorId, billNo: b.billNo?.trim() || null, billDate: b.billDate ?? null,
        amountPaise: amount, note: b.note ?? null, createdBy: req.auth.userId,
      }).execute();
      for (const l of resolved) {
        await trx.insertInto('purchaseReceiptLines').values({ id: uuidv7(), tenantId: req.auth.tenantId, receiptId, poLineId: l.poLineId, itemId: l.itemId, name: l.name, unit: l.unit, qty: l.qty, unitCostPaise: l.cost }).execute();
        await trx.updateTable('menuItems').set({ trackStock: true, purchasePricePaise: l.cost }).where('id', '=', l.itemId).execute();   // received stock is tracked from now on
        await moveStock(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, itemId: l.itemId, kind: 'purchase', qtyDelta: l.qty, unitCostPaise: l.cost, vendorId, note: po ? `PO #${po.poNo}${b.billNo ? ` · bill ${b.billNo}` : ''}` : b.billNo ? `Bill ${b.billNo}` : null, userId: req.auth.userId });
        if (l.poLineId) await trx.updateTable('purchaseOrderLines').set({ receivedQty: sql<number>`received_qty + ${l.qty}` }).where('id', '=', l.poLineId).execute();
      }
      let status: 'partial' | 'received' | null = null;
      if (po) {
        const all = await trx.selectFrom('purchaseOrderLines').select(['qty', 'receivedQty']).where('poId', '=', po.id).execute();
        const complete = all.every((l) => l.receivedQty + 1e-9 >= l.qty);
        status = complete ? 'received' : 'partial';
        await trx.updateTable('purchaseOrders').set({ status, closedAt: complete ? new Date() : null, updatedAt: new Date() }).where('id', '=', po.id).execute();
      }
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'purchase.received', entityType: 'purchase_receipt', entityId: receiptId, data: { poNo: po?.poNo ?? null, vendorId, amountPaise: amount, lines: resolved.length } });
      return { id: receiptId, amountPaise: amount, poStatus: status };
    });
    return reply.code(201).send(out);
  });

  // ------------------------------------------------------------ paying vendors
  app.post(`${base}/vendors/:vendorId/payments`, {
    preHandler: write,
    schema: { tags: tag, params: OutletIdParams('vendorId'), body: Type.Object({
      amountPaise: Type.Integer({ minimum: 1, maximum: 100_000_000 }), method: Method, receiptId: Type.Optional(Uuid),
      ref: Type.Optional(Type.String({ maxLength: 60 })), note: Type.Optional(Type.String({ maxLength: 300 })),
    }) },
  }, async (req, reply) => {
    const b = req.body;
    const row = await withTenant(req.auth.tenantId, async (trx) => {
      const v = await mustVendor(trx, req.params.vendorId);
      if (b.receiptId) {
        const r = await trx.selectFrom('purchaseReceipts').select(['id', 'amountPaise']).where('id', '=', b.receiptId).where('vendorId', '=', v.id).executeTakeFirst();
        if (!r) throw notFound('Bill');
        const paid = (await trx.selectFrom('vendorPayments').select(sql<number>`coalesce(sum(amount_paise), 0)::int`.as('p')).where('receiptId', '=', r.id).executeTakeFirstOrThrow()).p;
        if (b.amountPaise > r.amountPaise - paid) throw unprocessable('overpaid', 'That is more than is still due on this bill');
      }
      const id = uuidv7();
      await trx.insertInto('vendorPayments').values({ id, tenantId: req.auth.tenantId, outletId: req.outlet.id, vendorId: v.id, receiptId: b.receiptId ?? null, amountPaise: b.amountPaise, method: b.method, ref: b.ref?.trim() || null, note: b.note ?? null, createdBy: req.auth.userId }).execute();
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'vendor.paid', entityType: 'vendor', entityId: v.id, data: { amountPaise: b.amountPaise, method: b.method, receiptId: b.receiptId ?? null } });
      return { id, balancePaise: await payable(trx, v.id) };
    });
    return reply.code(201).send(row);
  });

  /** What we owe a vendor: everything they billed, less everything paid. Negative means paid in advance. */
  async function payable(trx: Trx, vendorId: string): Promise<number> {
    const r = await sql<{ b: number }>`select (coalesce((select sum(amount_paise) from purchase_receipts where vendor_id = ${vendorId}), 0) - coalesce((select sum(amount_paise) from vendor_payments where vendor_id = ${vendorId}), 0))::int as b`.execute(trx);
    return r.rows[0]!.b;
  }

  app.get(`${base}/vendors/:vendorId/ledger`, { preHandler: read, schema: { tags: tag, params: OutletIdParams('vendorId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const v = await trx.selectFrom('vendors').select(['id', 'name', 'phone', 'contactPerson']).where('id', '=', req.params.vendorId).where('archivedAt', 'is', null).executeTakeFirst();
      if (!v) throw notFound('Vendor');
      const bills = (await sql<any>`
        select r.id, r.bill_no, r.bill_date, r.amount_paise, r.received_at, r.po_id, p.po_no,
          coalesce((select sum(x.amount_paise) from vendor_payments x where x.receipt_id = r.id), 0)::int as paid_paise
        from purchase_receipts r left join purchase_orders p on p.id = r.po_id
        where r.vendor_id = ${v.id} order by r.received_at desc limit 100`.execute(trx)).rows;
      const payments = (await sql<any>`
        select x.id, x.amount_paise, x.method, x.ref, x.note, x.paid_at, x.receipt_id, r.bill_no
        from vendor_payments x left join purchase_receipts r on r.id = x.receipt_id
        where x.vendor_id = ${v.id} order by x.paid_at desc limit 100`.execute(trx)).rows;
      const orders = (await sql<any>`
        select p.id, p.po_no, p.status, p.expected_on, p.created_at,
          (select coalesce(sum(round(l.qty * l.unit_cost_paise)), 0)::int from purchase_order_lines l where l.po_id = p.id) as ordered_paise
        from purchase_orders p where p.vendor_id = ${v.id} order by p.created_at desc limit 50`.execute(trx)).rows;
      const billed = (await sql<{ s: number }>`select coalesce(sum(amount_paise), 0)::int as s from purchase_receipts where vendor_id = ${v.id}`.execute(trx)).rows[0]!.s;
      const paid = (await sql<{ s: number }>`select coalesce(sum(amount_paise), 0)::int as s from vendor_payments where vendor_id = ${v.id}`.execute(trx)).rows[0]!.s;
      return {
        vendor: v, balancePaise: billed - paid, billedPaise: billed, paidPaise: paid,
        bills: bills.map((b: any) => ({ ...b, duePaise: b.amountPaise - b.paidPaise })), payments, orders,
      };
    }));
};
