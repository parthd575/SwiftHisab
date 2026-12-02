import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { uuidv7 } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { resolveApprover } from '../../lib/approval.ts';
import { localDate, nextCounter } from '../../lib/counters.ts';
import { withTenant, type Trx } from '../../lib/db.ts';
import { conflict, notFound, unprocessable } from '../../lib/errors.ts';
import { assertInOutlet } from '../../lib/guards.ts';
import { Approval, clean, OutletIdParams, OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess } from '../../plugins/auth.ts';
import { assertInStock, assertQty } from '../stock/service.ts';
import { assertOpen, lockOrder, orderDetail, recordEvent, setTableStatus } from './service.ts';
import { paidPaise } from '../billing/service.ts';

const Channel = Type.Union(['dine_in', 'takeaway', 'zomato', 'swiggy', 'counter', 'job'].map((c) => Type.Literal(c)));
const Reason = Type.String({ minLength: 3, maxLength: 200 });

/** The sell screen opens a counter bill in advance. One that nobody has put anything on for half an hour is thrown away, leaving no record. */
const EMPTY_BILL_MINUTES = 30;
async function purgeEmptyCounterBills(trx: Trx, outletId: string) {
  const stale = sql`o.outlet_id = ${outletId} and o.channel = 'counter' and o.status = 'open' and o.opened_at < now() - make_interval(mins => ${EMPTY_BILL_MINUTES})
    and not exists (select 1 from payments p where p.order_id = o.id) and not exists (select 1 from invoices v where v.order_id = o.id) and not exists (select 1 from kots k where k.order_id = o.id)`;
  // Never had an item: nothing happened, so nothing is kept.
  await sql`delete from orders o where ${stale} and not exists (select 1 from order_items i where i.order_id = o.id)`.execute(trx);
  // Items were added and then all removed: that did happen (the removals are on record), so the bill is closed as cancelled rather than deleted.
  await sql`update orders o set status = 'cancelled', closed_at = now(), note = 'Abandoned empty bill' where ${stale}
    and exists (select 1 from order_items i where i.order_id = o.id) and not exists (select 1 from order_items i where i.order_id = o.id and i.status <> 'voided')`.execute(trx);
}

export const orderRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const guard = [outletAccess];
  const base = '/outlets/:outletId/orders';
  const tag = ['orders'];

  app.post(base, {
    preHandler: guard,
    schema: { tags: tag, params: OutletParams, body: Type.Object({
      id: Type.Optional(Uuid), channel: Type.Optional(Channel), tableId: Type.Optional(Uuid),
      pax: Type.Optional(Type.Integer({ minimum: 1, maximum: 200 })), note: Type.Optional(Type.String({ maxLength: 300 })),
      externalRef: Type.Optional(Type.String({ maxLength: 100 })), customerId: Type.Optional(Uuid),
    }) },
  }, async (req, reply) => {
    const b = req.body;
    const channel = b.channel ?? (b.tableId ? 'dine_in' : 'takeaway');
    if (channel === 'dine_in' && !b.tableId) throw unprocessable('table_required', 'Dine-in orders need a table');
    const id = b.id ?? uuidv7();
    const order = await withTenant(req.auth.tenantId, async (trx) => {
      const existing = await trx.selectFrom('orders').select('id').where('id', '=', id).executeTakeFirst();
      if (existing) return orderDetail(trx, req.outlet, id); // client retry of the same offline-created order
      if (b.tableId) {
        await assertInOutlet(trx, 'diningTables', [b.tableId], req.outlet.id);
        const active = await trx.selectFrom('orders').select('id').where('tableId', '=', b.tableId).where('status', 'in', ['open', 'billed']).executeTakeFirst();
        if (active) throw conflict('table_occupied', 'Table already has an active order');
      }
      const o = await trx.insertInto('orders').values({
        id, tenantId: req.auth.tenantId, outletId: req.outlet.id, tableId: b.tableId ?? null, channel, captainId: req.auth.userId,
        pax: b.pax ?? null, note: b.note ?? null, externalRef: b.externalRef ?? null, customerId: b.customerId ?? null, closedAt: null,
      }).returningAll().executeTakeFirstOrThrow();
      await setTableStatus(trx, o.tableId, 'occupied');
      await recordEvent(trx, o, 'order_opened', req.auth.userId, { channel, tableId: o.tableId, pax: o.pax });
      return orderDetail(trx, req.outlet, id);
    });
    return reply.code(201).send(order);
  });

  app.get(base, {
    preHandler: guard,
    schema: { tags: tag, params: OutletParams, querystring: Type.Object({
      status: Type.Optional(Type.Union(['open', 'billed', 'settled', 'cancelled'].map((s) => Type.Literal(s)))),
      tableId: Type.Optional(Uuid), limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 200, default: 50 })),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    await purgeEmptyCounterBills(trx, req.outlet.id);
    let q = trx.selectFrom('orders as o').leftJoin('diningTables as t', 't.id', 'o.tableId')
      .leftJoin('customers as cu', 'cu.id', 'o.customerId').leftJoin('jobCards as j', 'j.orderId', 'o.id')
      .select(['o.id', 'o.channel', 'o.status', 'o.tableId', 't.name as tableName', 'cu.name as customerName', 'j.id as jobId', 'j.jobNo', 'o.openedAt'])
      .select((eb) => eb.selectFrom('orderItems as i').select(sql<number>`coalesce(sum(i.qty * (i.unit_price_paise + i.modifier_total_paise)), 0)::int`.as('s'))
        .whereRef('i.orderId', '=', 'o.id').where('i.status', '!=', 'voided').as('subtotalPaise'))
      .where('o.outletId', '=', req.outlet.id).orderBy('o.openedAt', 'desc').limit(req.query.limit ?? 50);
    q = req.query.status ? q.where('o.status', '=', req.query.status) : q.where('o.status', 'in', ['open', 'billed']);
    if (req.query.tableId) q = q.where('o.tableId', '=', req.query.tableId);
    return q.execute();
  }));

  app.get(`${base}/:orderId`, { preHandler: guard, schema: { tags: tag, params: OutletIdParams('orderId') } }, async (req) =>
    withTenant(req.auth.tenantId, (trx) => orderDetail(trx, req.outlet, req.params.orderId)));

  // ------------------------------------------------------------ items
  app.post(`${base}/:orderId/items`, {
    preHandler: guard,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({
      items: Type.Array(Type.Object({
        id: Type.Optional(Uuid), menuItemId: Uuid, qty: Type.Number({ minimum: 0.001, maximum: 99999 }),
        modifierIds: Type.Optional(Type.Array(Uuid, { maxItems: 20 })),
        course: Type.Optional(Type.Integer({ minimum: 1, maximum: 9 })), note: Type.Optional(Type.String({ maxLength: 200 })),
      }), { minItems: 1, maxItems: 50 }),
    }) },
  }, async (req, reply) => {
    const created = await withTenant(req.auth.tenantId, async (trx) => {
      const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
      assertOpen(order);
      const menuIds = [...new Set(req.body.items.map((i) => i.menuItemId))];
      const menu = await trx.selectFrom('menuItems').selectAll().where('id', 'in', menuIds).where('outletId', '=', req.outlet.id).where('archivedAt', 'is', null).execute();
      if (menu.length !== menuIds.length) throw unprocessable('item_not_found', 'One or more menu items do not exist');
      const links = await trx.selectFrom('itemModifierGroups').select(['itemId', 'groupId']).where('itemId', 'in', menuIds).execute();
      const groupIds = [...new Set(links.map((l) => l.groupId))];
      const groups = groupIds.length ? await trx.selectFrom('modifierGroups').selectAll().where('id', 'in', groupIds).where('archivedAt', 'is', null).execute() : [];
      const mods = groupIds.length ? await trx.selectFrom('modifiers').selectAll().where('groupId', 'in', groupIds).execute() : [];

      await assertInStock(trx, { tenantId: req.auth.tenantId, outlet: req.outlet, orderId: order.id, wants: req.body.items.map((l) => { const m = menu.find((x) => x.id === l.menuItemId)!; return { id: m.id, name: m.name, unit: m.unit, trackStock: m.trackStock, stockQty: m.stockQty, qty: l.qty }; }) });
      const ids: string[] = [];
      for (const line of req.body.items) {
        const item = menu.find((m) => m.id === line.menuItemId)!;
        if (!item.isAvailable) throw unprocessable('item_unavailable', `${item.name} is currently unavailable`);
        const allowed = groups.filter((g) => links.some((l) => l.itemId === item.id && l.groupId === g.id));
        const picked = [...new Set(line.modifierIds ?? [])].map((mid) => {
          const m = mods.find((x) => x.id === mid && allowed.some((g) => g.id === x.groupId));
          if (!m) throw unprocessable('invalid_modifier', `Modifier ${mid} is not valid for ${item.name}`);
          return m;
        });
        for (const g of allowed) {
          const n = picked.filter((m) => m.groupId === g.id).length;
          if (n < g.minSelect || n > g.maxSelect) {
            throw unprocessable('modifier_selection_invalid', `${item.name}: "${g.name}" needs ${g.minSelect}-${g.maxSelect} selection(s), got ${n}`);
          }
        }
        assertQty(item.unit, line.qty, item.name);
        const id = line.id ?? uuidv7();
        ids.push(id);
        await trx.insertInto('orderItems').values({
          id, tenantId: req.auth.tenantId, outletId: req.outlet.id, orderId: order.id, menuItemId: item.id, name: item.name,
          qty: line.qty, unit: item.unit, kind: item.kind, unitPricePaise: item.basePricePaise,
          modifiers: JSON.stringify(picked.map((m) => ({ id: m.id, groupId: m.groupId, group: allowed.find((g) => g.id === m.groupId)!.name, kind: allowed.find((g) => g.id === m.groupId)!.kind, name: m.name, priceDeltaPaise: m.priceDeltaPaise }))),
          modifierTotalPaise: picked.reduce((a, m) => a + m.priceDeltaPaise, 0), gstRateBps: item.gstRateBps, hsnSac: item.hsnSac,
          stationId: item.stationId, vegType: item.vegType, course: line.course ?? 1, kotId: null, note: line.note ?? null,
          voidReason: null, voidedBy: null, createdBy: req.auth.userId,
        }).onConflict((oc) => oc.column('id').doNothing()).execute();
      }
      await recordEvent(trx, order, 'items_added', req.auth.userId, { itemIds: ids });
      return trx.selectFrom('orderItems').selectAll().where('id', 'in', ids).execute();
    });
    return reply.code(201).send({ items: created });
  });

  app.patch(`${base}/:orderId/items/:itemId`, {
    preHandler: guard,
    schema: { tags: tag, params: Type.Object({ outletId: Uuid, orderId: Uuid, itemId: Uuid }),
      body: Type.Object({ qty: Type.Optional(Type.Number({ minimum: 0.001, maximum: 99999 })), note: Type.Optional(Type.String({ maxLength: 200 })), course: Type.Optional(Type.Integer({ minimum: 1, maximum: 9 })) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
    assertOpen(order);
    const item = await trx.selectFrom('orderItems').selectAll().where('id', '=', req.params.itemId).where('orderId', '=', order.id).executeTakeFirst();
    if (!item) throw notFound('Order item');
    if (item.status !== 'pending') throw conflict('item_already_fired', 'Fired items cannot be edited; void and re-add instead');
    if (req.body.qty !== undefined) {
      assertQty(item.unit, req.body.qty, item.name);
      const m = await trx.selectFrom('menuItems').select(['id', 'name', 'unit', 'trackStock', 'stockQty']).where('id', '=', item.menuItemId).executeTakeFirst();
      if (m) await assertInStock(trx, { tenantId: req.auth.tenantId, outlet: req.outlet, orderId: order.id, excludeLineId: item.id, wants: [{ ...m, qty: req.body.qty }] });
    }
    const row = await trx.updateTable('orderItems').set({ qty: req.body.qty ?? item.qty, note: req.body.note ?? item.note, course: req.body.course ?? item.course })
      .where('id', '=', item.id).returningAll().executeTakeFirstOrThrow();
    await recordEvent(trx, order, 'item_edited', req.auth.userId, { itemId: item.id, ...req.body });
    return row;
  }));

  app.post(`${base}/:orderId/items/:itemId/void`, {
    preHandler: guard,
    schema: { tags: tag, params: Type.Object({ outletId: Uuid, orderId: Uuid, itemId: Uuid }), body: Type.Object({ reason: Reason, approval: Type.Optional(Approval) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
    assertOpen(order);
    const item = await trx.selectFrom('orderItems').selectAll().where('id', '=', req.params.itemId).where('orderId', '=', order.id).forUpdate().executeTakeFirst();
    if (!item) throw notFound('Order item');
    if (item.status === 'voided') throw conflict('already_voided', 'Item is already voided');
    // Removing an item the kitchen already has is a leakage risk: manager approval + audit trail.
    const approverId = item.status === 'fired' ? await resolveApprover(trx, req.auth, req.body.approval) : null;
    const row = await trx.updateTable('orderItems').set({ status: 'voided', voidReason: req.body.reason, voidedBy: approverId ?? req.auth.userId })
      .where('id', '=', item.id).returningAll().executeTakeFirstOrThrow();
    if (item.kotId) {
      const left = await trx.selectFrom('orderItems').select('id').where('kotId', '=', item.kotId).where('status', '!=', 'voided').executeTakeFirst();
      if (!left) await trx.updateTable('kots').set({ status: 'cancelled', updatedAt: new Date() }).where('id', '=', item.kotId).execute();
    }
    await recordEvent(trx, order, 'item_voided', req.auth.userId, { itemId: item.id, kotId: item.kotId, reason: req.body.reason });
    if (item.status === 'fired') {
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, approverId, action: 'order.item_voided', entityType: 'order', entityId: order.id,
        data: { itemId: item.id, name: item.name, qty: item.qty, amountPaise: (item.unitPricePaise + item.modifierTotalPaise) * item.qty, reason: req.body.reason } });
    }
    return row;
  }));

  // ------------------------------------------------------------ KOT firing (hold & fire by course)
  app.post(`${base}/:orderId/kots`, {
    preHandler: guard,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({
      courses: Type.Optional(Type.Array(Type.Integer({ minimum: 1, maximum: 9 }), { minItems: 1 })),
      itemIds: Type.Optional(Type.Array(Uuid, { minItems: 1 })),
    }) },
  }, async (req, reply) => {
    const result = await withTenant(req.auth.tenantId, async (trx) => {
      const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
      assertOpen(order);
      let q = trx.selectFrom('orderItems').selectAll().where('orderId', '=', order.id).where('status', '=', 'pending');
      if (req.body.courses) q = q.where('course', 'in', req.body.courses);
      if (req.body.itemIds) q = q.where('id', 'in', req.body.itemIds);
      const pending = await q.orderBy('createdAt').execute();
      if (!pending.length) throw unprocessable('nothing_to_fire', 'No pending items match');

      const byStation = new Map<string | null, typeof pending>();
      for (const it of pending) byStation.set(it.stationId, [...(byStation.get(it.stationId) ?? []), it]);
      const day = localDate(new Date(), req.outlet.timezone);
      const kots = [];
      for (const [stationId, items] of byStation) {
        const kotNumber = await nextCounter(trx, req.auth.tenantId, req.outlet.id, `kot:${day}`);
        const kot = await trx.insertInto('kots').values({
          id: uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, orderId: order.id, stationId, kotNumber, createdBy: req.auth.userId,
        }).returningAll().executeTakeFirstOrThrow();
        await trx.updateTable('orderItems').set({ status: 'fired', kotId: kot.id }).where('id', 'in', items.map((i) => i.id)).execute();
        kots.push({ ...kot, items: items.map((i) => ({ ...i, status: 'fired' as const, kotId: kot.id })) });
      }
      await recordEvent(trx, order, 'kots_fired', req.auth.userId, { kotIds: kots.map((k) => k.id) });
      return kots;
    });
    return reply.code(201).send({ kots: result });
  });

  // Correct the guest count after the table is open, or attach a customer (kirana credit, garage owner).
  app.patch(`${base}/:orderId`, {
    preHandler: guard,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({ pax: Type.Optional(Type.Integer({ minimum: 1, maximum: 200 })), customerId: Type.Optional(Type.Union([Uuid, Type.Null()])) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
    // Linking a customer to an issued bill does not change the bill (its printed details were fixed when it was issued), so it is allowed
    // until the bill is paid; e.g. to put it on credit. Not once credit was given: that is on the current customer's account.
    const customerOnly = req.body.pax === undefined && req.body.customerId !== undefined;
    if (customerOnly && order.status === 'billed') {
      const onCredit = await trx.selectFrom('payments').select('id').where('orderId', '=', order.id).where('method', '=', 'credit').where('status', '=', 'captured').executeTakeFirst();
      if (onCredit) throw conflict('credit_given', 'Part of this bill is already on the customer’s credit, so its customer cannot change.');
    } else assertOpen(order);
    await trx.updateTable('orders').set(clean({ pax: req.body.pax, customerId: req.body.customerId })).where('id', '=', order.id).execute();
    await recordEvent(trx, order, req.body.customerId !== undefined ? 'customer_set' : 'pax_changed', req.auth.userId, { ...(req.body.pax !== undefined ? { from: order.pax, to: req.body.pax } : {}), ...(req.body.customerId !== undefined ? { customerId: req.body.customerId } : {}) });
    return orderDetail(trx, req.outlet, order.id);
  }));

  // ------------------------------------------------------------ table operations
  app.post(`${base}/:orderId/shift`, {
    preHandler: guard,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({ tableId: Uuid }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
    assertOpen(order);
    await assertInOutlet(trx, 'diningTables', [req.body.tableId], req.outlet.id);
    if (order.tableId === req.body.tableId) throw conflict('same_table', 'Order is already on this table');
    const active = await trx.selectFrom('orders').select('id').where('tableId', '=', req.body.tableId).where('status', 'in', ['open', 'billed']).executeTakeFirst();
    if (active) throw conflict('table_occupied', 'Target table already has an active order');
    await trx.updateTable('orders').set({ tableId: req.body.tableId }).where('id', '=', order.id).execute();
    await setTableStatus(trx, order.tableId, 'vacant');
    await setTableStatus(trx, req.body.tableId, 'occupied');
    await recordEvent(trx, order, 'table_shifted', req.auth.userId, { from: order.tableId, to: req.body.tableId });
    return orderDetail(trx, req.outlet, order.id);
  }));

  app.post(`${base}/:orderId/merge`, {
    preHandler: guard,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({ sourceOrderIds: Type.Array(Uuid, { minItems: 1, maxItems: 10 }) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const sourceIds = [...new Set(req.body.sourceOrderIds)];
    if (sourceIds.includes(req.params.orderId)) throw unprocessable('invalid_merge', 'An order cannot be merged into itself');
    // Lock in a stable order to avoid deadlocks between concurrent merges.
    const all = await trx.selectFrom('orders').selectAll().where('id', 'in', [req.params.orderId, ...sourceIds]).where('outletId', '=', req.outlet.id).orderBy('id').forUpdate().execute();
    const target = all.find((o) => o.id === req.params.orderId);
    const sources = all.filter((o) => o.id !== req.params.orderId);
    if (!target) throw notFound('Order');
    if (sources.length !== sourceIds.length) throw notFound('Source order');
    assertOpen(target);
    sources.forEach(assertOpen);
    await trx.updateTable('orderItems').set({ orderId: target.id }).where('orderId', 'in', sourceIds).execute();
    await trx.updateTable('kots').set({ orderId: target.id }).where('orderId', 'in', sourceIds).execute();
    for (const s of sources) {
      await trx.updateTable('orders').set({ status: 'cancelled', closedAt: new Date(), note: `Merged into ${target.id}` }).where('id', '=', s.id).execute();
      await setTableStatus(trx, s.tableId, 'vacant');
      await recordEvent(trx, s, 'order_merged_away', req.auth.userId, { into: target.id });
    }
    await recordEvent(trx, target, 'orders_merged', req.auth.userId, { sources: sourceIds });
    await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'order.merged', entityType: 'order', entityId: target.id, data: { sources: sourceIds } });
    return orderDetail(trx, req.outlet, target.id);
  }));

  app.post(`${base}/:orderId/split`, {
    preHandler: guard,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({
      itemIds: Type.Array(Uuid, { minItems: 1 }), tableId: Type.Optional(Uuid), newOrderId: Type.Optional(Uuid),
    }) },
  }, async (req, reply) => {
    const result = await withTenant(req.auth.tenantId, async (trx) => {
      const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
      assertOpen(order);
      const moving = [...new Set(req.body.itemIds)];
      const items = await trx.selectFrom('orderItems').select(['id', 'status']).where('orderId', '=', order.id).execute();
      if (!moving.every((id) => items.some((i) => i.id === id && i.status !== 'voided'))) throw unprocessable('invalid_split', 'Some items are not active items of this order');
      if (!items.some((i) => i.status !== 'voided' && !moving.includes(i.id))) throw unprocessable('invalid_split', 'At least one item must stay on the original order');
      if (req.body.tableId) {
        await assertInOutlet(trx, 'diningTables', [req.body.tableId], req.outlet.id);
        const active = await trx.selectFrom('orders').select('id').where('tableId', '=', req.body.tableId).where('status', 'in', ['open', 'billed']).executeTakeFirst();
        if (active) throw conflict('table_occupied', 'Target table already has an active order');
      }
      const created = await trx.insertInto('orders').values({
        id: req.body.newOrderId ?? uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, tableId: req.body.tableId ?? null,
        channel: order.channel, captainId: order.captainId, pax: null, note: `Split from ${order.id}`, externalRef: null, closedAt: null,
      }).returningAll().executeTakeFirstOrThrow();
      await trx.updateTable('orderItems').set({ orderId: created.id }).where('id', 'in', moving).execute();
      await setTableStatus(trx, created.tableId, 'occupied');
      await recordEvent(trx, order, 'order_split', req.auth.userId, { newOrderId: created.id, itemIds: moving });
      await recordEvent(trx, created, 'order_opened', req.auth.userId, { splitFrom: order.id });
      return { source: await orderDetail(trx, req.outlet, order.id), created: await orderDetail(trx, req.outlet, created.id) };
    });
    return reply.code(201).send(result);
  });

  app.post(`${base}/:orderId/cancel`, {
    preHandler: guard,
    schema: { tags: tag, params: OutletIdParams('orderId'), body: Type.Object({ reason: Reason, approval: Type.Optional(Approval) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const order = await lockOrder(trx, req.outlet.id, req.params.orderId);
    assertOpen(order);
    // Only a reopened bill can be open with money taken. Cancelling here would leave that money unaccounted for: it is refunded by
    // issuing the bill again and cancelling that bill (its credit note refunds every payment).
    if ((await paidPaise(trx, order.id)) > 0) throw conflict('has_payments', 'Payments were already taken on this order. Charge it to issue the bill again, then cancel that bill to refund them.');
    const fired = await trx.selectFrom('orderItems').select('id').where('orderId', '=', order.id).where('status', '=', 'fired').executeTakeFirst();
    const approverId = fired ? await resolveApprover(trx, req.auth, req.body.approval) : null;
    await trx.updateTable('orders').set({ status: 'cancelled', closedAt: new Date(), note: req.body.reason }).where('id', '=', order.id).execute();
    await trx.updateTable('jobCards').set({ status: 'cancelled', updatedAt: new Date() }).where('orderId', '=', order.id).execute();
    await trx.updateTable('kots').set({ status: 'cancelled', updatedAt: new Date() }).where('orderId', '=', order.id).where('status', 'in', ['pending', 'preparing', 'ready']).execute();
    await setTableStatus(trx, order.tableId, 'vacant');
    await recordEvent(trx, order, 'order_cancelled', req.auth.userId, { reason: req.body.reason });
    await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, approverId, action: 'order.cancelled', entityType: 'order', entityId: order.id, data: { reason: req.body.reason, hadFiredItems: !!fired } });
    return orderDetail(trx, req.outlet, order.id);
  }));
};
