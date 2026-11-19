import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { withTenant } from '../../lib/db.ts';
import { conflict, notFound } from '../../lib/errors.ts';
import { OutletIdParams, OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess } from '../../plugins/auth.ts';

const Status = Type.Union(['pending', 'preparing', 'ready', 'served', 'cancelled'].map((s) => Type.Literal(s)));
const NEXT: Record<string, string[]> = {
  pending: ['preparing', 'ready', 'cancelled'], preparing: ['ready', 'cancelled'], ready: ['served'], served: [], cancelled: [],
};

export const kotRoutes: FastifyPluginAsyncTypebox = async (app) => {
  // KDS feed: active tickets (optionally per station) with their items.
  app.get('/outlets/:outletId/kots', {
    preHandler: outletAccess,
    schema: { tags: ['kitchen'], params: OutletParams, querystring: Type.Object({
      status: Type.Optional(Type.String({ pattern: '^(pending|preparing|ready|served|cancelled)(,(pending|preparing|ready|served|cancelled))*$' })),
      stationId: Type.Optional(Uuid),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const statuses = (req.query.status ?? 'pending,preparing').split(',') as ('pending' | 'preparing' | 'ready' | 'served' | 'cancelled')[];
    let q = trx.selectFrom('kots as k').innerJoin('orders as o', 'o.id', 'k.orderId').leftJoin('diningTables as t', 't.id', 'o.tableId')
      .select(['k.id', 'k.kotNumber', 'k.status', 'k.stationId', 'k.orderId', 'k.createdAt', 'k.updatedAt', 'o.channel', 't.name as tableName'])
      .where('k.outletId', '=', req.outlet.id).where('k.status', 'in', statuses).orderBy('k.createdAt');
    if (req.query.stationId) q = q.where('k.stationId', '=', req.query.stationId);
    const kots = await q.execute();
    const items = kots.length ? await trx.selectFrom('orderItems').select(['id', 'kotId', 'name', 'qty', 'modifiers', 'note', 'vegType', 'course', 'status'])
      .where('kotId', 'in', kots.map((k) => k.id)).where('status', '!=', 'voided').execute() : [];
    return kots.map((k) => ({ ...k, items: items.filter((i) => i.kotId === k.id) }));
  }));

  app.patch('/outlets/:outletId/kots/:kotId/status', {
    preHandler: outletAccess,
    schema: { tags: ['kitchen'], params: OutletIdParams('kotId'), body: Type.Object({ status: Status }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const kot = await trx.selectFrom('kots').selectAll().where('id', '=', req.params.kotId).where('outletId', '=', req.outlet.id).forUpdate().executeTakeFirst();
    if (!kot) throw notFound('KOT');
    if (!NEXT[kot.status]!.includes(req.body.status)) throw conflict('invalid_transition', `Cannot move a ${kot.status} KOT to ${req.body.status}`);
    return trx.updateTable('kots').set({ status: req.body.status, updatedAt: new Date() }).where('id', '=', kot.id).returningAll().executeTakeFirstOrThrow();
  }));
};
