import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { uuidv7 } from '@pos/shared';
import { withTenant } from '../../lib/db.ts';
import { forbidden, notFound } from '../../lib/errors.ts';
import { assertInOutlet } from '../../lib/guards.ts';
import { clean, OutletIdParams, OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';
import { cachedReply } from '../../lib/cache.ts';

const TableStatus = Type.Union(['vacant', 'occupied', 'bill_printed', 'cleaning'].map((s) => Type.Literal(s)));

export const setupRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const read = [outletAccess];
  const write = [outletAccess, requireRole('manager')];
  const base = '/outlets/:outletId';

  // ---- floors (Indoor / Garden / Rooftop ... configurable per outlet)
  app.get(`${base}/floors`, { preHandler: read, schema: { tags: ['setup'], params: OutletParams } }, async (req, reply) =>
    cachedReply(req, reply, 'catalog', `floors:${req.outlet.id}`, 300, () => withTenant(req.auth.tenantId, (trx) => trx.selectFrom('floors').selectAll().where('outletId', '=', req.outlet.id).orderBy('sort').orderBy('name').execute())));

  app.post(`${base}/floors`, {
    preHandler: write,
    schema: { tags: ['setup'], params: OutletParams, body: Type.Object({ id: Type.Optional(Uuid), name: Type.String({ minLength: 1, maxLength: 60 }), sort: Type.Optional(Type.Integer()) }) },
  }, async (req, reply) => reply.code(201).send(await withTenant(req.auth.tenantId, (trx) =>
    trx.insertInto('floors').values({ id: req.body.id ?? uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, name: req.body.name, sort: req.body.sort ?? 0 }).returningAll().executeTakeFirstOrThrow())));

  app.patch(`${base}/floors/:floorId`, {
    preHandler: write,
    schema: { tags: ['setup'], params: OutletIdParams('floorId'), body: Type.Object({ name: Type.Optional(Type.String({ minLength: 1 })), sort: Type.Optional(Type.Integer()) }) },
  }, async (req) => {
    const row = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('floors').set(clean(req.body)).where('id', '=', req.params.floorId).where('outletId', '=', req.outlet.id).returningAll().executeTakeFirst());
    if (!row) throw notFound('Floor');
    return row;
  });

  app.delete(`${base}/floors/:floorId`, { preHandler: write, schema: { tags: ['setup'], params: OutletIdParams('floorId') } }, async (req, reply) => {
    const r = await withTenant(req.auth.tenantId, (trx) => trx.deleteFrom('floors').where('id', '=', req.params.floorId).where('outletId', '=', req.outlet.id).executeTakeFirst());
    if (!r.numDeletedRows) throw notFound('Floor');
    return reply.code(204).send();
  });

  // ---- stations (kitchen, barista, ...)
  app.get(`${base}/stations`, { preHandler: read, schema: { tags: ['setup'], params: OutletParams } }, async (req, reply) =>
    cachedReply(req, reply, 'catalog', `stations:${req.outlet.id}`, 300, () => withTenant(req.auth.tenantId, (trx) => trx.selectFrom('stations').selectAll().where('outletId', '=', req.outlet.id).orderBy('name').execute())));

  app.post(`${base}/stations`, {
    preHandler: write,
    schema: { tags: ['setup'], params: OutletParams, body: Type.Object({ id: Type.Optional(Uuid), name: Type.String({ minLength: 1, maxLength: 60 }) }) },
  }, async (req, reply) => reply.code(201).send(await withTenant(req.auth.tenantId, (trx) =>
    trx.insertInto('stations').values({ id: req.body.id ?? uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, name: req.body.name }).returningAll().executeTakeFirstOrThrow())));

  app.patch(`${base}/stations/:stationId`, {
    preHandler: write,
    schema: { tags: ['setup'], params: OutletIdParams('stationId'), body: Type.Object({ name: Type.String({ minLength: 1 }) }) },
  }, async (req) => {
    const row = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('stations').set({ name: req.body.name }).where('id', '=', req.params.stationId).where('outletId', '=', req.outlet.id).returningAll().executeTakeFirst());
    if (!row) throw notFound('Station');
    return row;
  });

  app.delete(`${base}/stations/:stationId`, { preHandler: write, schema: { tags: ['setup'], params: OutletIdParams('stationId') } }, async (req, reply) => {
    const r = await withTenant(req.auth.tenantId, (trx) => trx.deleteFrom('stations').where('id', '=', req.params.stationId).where('outletId', '=', req.outlet.id).executeTakeFirst());
    if (!r.numDeletedRows) throw notFound('Station');
    return reply.code(204).send();
  });

  // ---- tables: the floor map, with live status + running total for the table timer
  app.get(`${base}/tables`, { preHandler: read, schema: { tags: ['setup'], params: OutletParams, querystring: Type.Object({ floorId: Type.Optional(Uuid) }) } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      let q = trx.selectFrom('diningTables as t')
        .leftJoin('orders as o', (j) => j.onRef('o.tableId', '=', 't.id').on('o.status', 'in', ['open', 'billed']))
        .select(['t.id', 't.floorId', 't.name', 't.seats', 't.status', 't.statusChangedAt', 'o.id as activeOrderId', 'o.openedAt as orderOpenedAt'])
        .select((eb) => eb.selectFrom('orderItems as i').select(sql<number>`coalesce(sum(i.qty * (i.unit_price_paise + i.modifier_total_paise)), 0)::int`.as('s'))
          .whereRef('i.orderId', '=', 'o.id').where('i.status', '!=', 'voided').as('runningTotalPaise'))
        .where('t.outletId', '=', req.outlet.id).orderBy('t.name');
      if (req.query.floorId) q = q.where('t.floorId', '=', req.query.floorId);
      return q.execute();
    }));

  app.post(`${base}/tables`, {
    preHandler: write,
    schema: { tags: ['setup'], params: OutletParams, body: Type.Object({
      id: Type.Optional(Uuid), floorId: Uuid, name: Type.String({ minLength: 1, maxLength: 30 }), seats: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    }) },
  }, async (req, reply) => reply.code(201).send(await withTenant(req.auth.tenantId, async (trx) => {
    await assertInOutlet(trx, 'floors', [req.body.floorId], req.outlet.id);
    return trx.insertInto('diningTables').values({
      id: req.body.id ?? uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, floorId: req.body.floorId,
      name: req.body.name, seats: req.body.seats ?? 4,
    }).returningAll().executeTakeFirstOrThrow();
  })));

  app.patch(`${base}/tables/:tableId`, {
    preHandler: write,
    schema: { tags: ['setup'], params: OutletIdParams('tableId'), body: Type.Object({
      floorId: Type.Optional(Uuid), name: Type.Optional(Type.String({ minLength: 1 })), seats: Type.Optional(Type.Integer({ minimum: 1 })),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    if (req.body.floorId) await assertInOutlet(trx, 'floors', [req.body.floorId], req.outlet.id);
    const row = await trx.updateTable('diningTables').set(clean(req.body)).where('id', '=', req.params.tableId).where('outletId', '=', req.outlet.id).returningAll().executeTakeFirst();
    if (!row) throw notFound('Table');
    return row;
  }));

  app.delete(`${base}/tables/:tableId`, { preHandler: write, schema: { tags: ['setup'], params: OutletIdParams('tableId') } }, async (req, reply) => {
    const r = await withTenant(req.auth.tenantId, (trx) => trx.deleteFrom('diningTables').where('id', '=', req.params.tableId).where('outletId', '=', req.outlet.id).executeTakeFirst());
    if (!r.numDeletedRows) throw notFound('Table');
    return reply.code(204).send();
  });

  // Manual status changes: anyone can mark a cleaned table vacant; other overrides need a manager.
  app.patch(`${base}/tables/:tableId/status`, {
    preHandler: read,
    schema: { tags: ['setup'], params: OutletIdParams('tableId'), body: Type.Object({ status: TableStatus }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const t = await trx.selectFrom('diningTables').selectAll().where('id', '=', req.params.tableId).where('outletId', '=', req.outlet.id).forUpdate().executeTakeFirst();
    if (!t) throw notFound('Table');
    const isRelease = t.status === 'cleaning' && req.body.status === 'vacant';
    if (!isRelease && req.auth.role !== 'owner' && req.auth.role !== 'manager') {
      throw forbidden('insufficient_role', 'Only a manager can override table status');
    }
    const active = await trx.selectFrom('orders').select('id').where('tableId', '=', t.id).where('status', 'in', ['open', 'billed']).executeTakeFirst();
    if (active && req.body.status === 'vacant') throw forbidden('table_in_use', 'Table has an active order');
    return trx.updateTable('diningTables').set({ status: req.body.status, statusChangedAt: new Date() }).where('id', '=', t.id).returningAll().executeTakeFirstOrThrow();
  }));
};
