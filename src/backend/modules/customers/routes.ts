import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { uuidv7 } from '@pos/shared';
import { withTenant, type Trx } from '../../lib/db.ts';
import { notFound, unprocessable } from '../../lib/errors.ts';
import { clean, OutletIdParams, OutletParams } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';
import { audit } from '../../lib/audit.ts';

const Gstin = Type.String({ pattern: '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$' });
const Phone = Type.String({ pattern: '^[0-9+]{8,15}$' });
const Fields = {
  name: Type.String({ minLength: 1, maxLength: 100 }),
  phone: Type.Optional(Type.Union([Phone, Type.Null()])),
  gstin: Type.Optional(Type.Union([Gstin, Type.Null()])),
  address: Type.Optional(Type.Union([Type.String({ maxLength: 300 }), Type.Null()])),
  notes: Type.Optional(Type.Union([Type.String({ maxLength: 500 }), Type.Null()])),
};

/** What a customer currently owes (khata): the sum of their ledger. */
export async function balanceOf(trx: Trx, customerId: string): Promise<number> {
  const r = await trx.selectFrom('ledgerEntries').select(sql<number>`coalesce(sum(amount_paise), 0)::int`.as('b')).where('customerId', '=', customerId).executeTakeFirstOrThrow();
  return r.b;
}

/** Customers belong to the business (shared by its outlets); kirana uses them for credit, garages for vehicle owners. */
export const customerRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const cashier = [outletAccess, requireRole('cashier')];
  const base = '/outlets/:outletId/customers';
  const tag = ['customers'];

  app.get(base, {
    preHandler: cashier,
    schema: { tags: tag, params: OutletParams, querystring: Type.Object({ q: Type.Optional(Type.String({ maxLength: 60 })), owing: Type.Optional(Type.Boolean()) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    let q = trx.selectFrom('customers as c').select(['c.id', 'c.name', 'c.phone', 'c.gstin', 'c.notes', 'c.createdAt'])
      .select((eb) => eb.selectFrom('ledgerEntries as l').select(sql<number>`coalesce(sum(l.amount_paise), 0)::int`.as('b')).whereRef('l.customerId', '=', 'c.id').as('balancePaise'))
      .where('c.archivedAt', 'is', null).orderBy('c.name').limit(200);
    if (req.query.q) { const like = `%${req.query.q.replace(/[%_]/g, '')}%`; q = q.where((eb) => eb.or([eb('c.name', 'ilike', like), eb('c.phone', 'like', like)])); }
    const rows = await q.execute();
    return req.query.owing ? rows.filter((r) => (r.balancePaise ?? 0) > 0) : rows;
  }));

  app.post(base, { preHandler: cashier, schema: { tags: tag, params: OutletParams, body: Type.Object({ id: Type.Optional(Type.String({ format: 'uuid' })), ...Fields }) } }, async (req, reply) => {
    const b = req.body;
    const row = await withTenant(req.auth.tenantId, (trx) => trx.insertInto('customers').values({
      id: b.id ?? uuidv7(), tenantId: req.auth.tenantId, name: b.name.trim(), phone: b.phone ?? null, gstin: b.gstin ?? null, address: b.address ?? null, notes: b.notes ?? null,
    }).returningAll().executeTakeFirstOrThrow());
    return reply.code(201).send({ ...row, balancePaise: 0 });
  });

  app.get(`${base}/:customerId`, { preHandler: cashier, schema: { tags: tag, params: OutletIdParams('customerId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const c = await trx.selectFrom('customers').selectAll().where('id', '=', req.params.customerId).executeTakeFirst();
      if (!c) throw notFound('Customer');
      const ledger = await trx.selectFrom('ledgerEntries').select(['id', 'kind', 'amountPaise', 'orderId', 'method', 'note', 'createdAt']).where('customerId', '=', c.id).orderBy('createdAt', 'desc').limit(100).execute();
      return { ...c, balancePaise: await balanceOf(trx, c.id), ledger };
    }));

  app.patch(`${base}/:customerId`, { preHandler: cashier, schema: { tags: tag, params: OutletIdParams('customerId'), body: Type.Partial(Type.Object(Fields)) } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const row = await trx.updateTable('customers').set(clean(req.body)).where('id', '=', req.params.customerId).returningAll().executeTakeFirst();
      if (!row) throw notFound('Customer');
      return { ...row, balancePaise: await balanceOf(trx, row.id) };
    }));

  // Customer pays off (part of) what they owe.
  app.post(`${base}/:customerId/payments`, {
    preHandler: cashier,
    schema: { tags: tag, params: OutletIdParams('customerId'), body: Type.Object({
      amountPaise: Type.Integer({ minimum: 1 }), method: Type.Union(['cash', 'upi', 'card', 'other'].map((m) => Type.Literal(m))), note: Type.Optional(Type.String({ maxLength: 200 })),
    }) },
  }, async (req, reply) => {
    const out = await withTenant(req.auth.tenantId, async (trx) => {
      const c = await trx.selectFrom('customers').select('id').where('id', '=', req.params.customerId).forUpdate().executeTakeFirst();
      if (!c) throw notFound('Customer');
      const owed = await balanceOf(trx, c.id);
      if (req.body.amountPaise > owed) throw unprocessable('overpayment', `This customer owes ${owed} paise; a payment cannot be more than that`);
      await trx.insertInto('ledgerEntries').values({
        id: uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, customerId: c.id, kind: 'payment', amountPaise: -req.body.amountPaise,
        orderId: null, method: req.body.method, note: req.body.note ?? null, createdBy: req.auth.userId,
      }).execute();
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'khata.payment', entityType: 'customer', entityId: c.id, data: { amountPaise: req.body.amountPaise, method: req.body.method } });
      return { balancePaise: owed - req.body.amountPaise };
    });
    return reply.code(201).send(out);
  });
};
