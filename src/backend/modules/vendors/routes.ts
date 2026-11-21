import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { uuidv7 } from '@pos/shared';
import { withTenant } from '../../lib/db.ts';
import { notFound } from '../../lib/errors.ts';
import { clean, OutletIdParams, OutletParams } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';
import { cachedReply } from '../../lib/cache.ts';

const Opt = (max: number) => Type.Optional(Type.Union([Type.String({ maxLength: max }), Type.Null()]));
const Fields = {
  name: Type.String({ minLength: 1, maxLength: 100 }),
  phone: Type.Optional(Type.Union([Type.String({ pattern: '^[0-9+]{8,15}$' }), Type.Null()])),
  contactPerson: Opt(100), category: Opt(60), address: Opt(300), notes: Opt(500),
  gstin: Type.Optional(Type.Union([Type.String({ pattern: '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$' }), Type.Null()])),
};

/** Supplier contacts. Anyone who can sell may look them up (to call a vendor); only managers change them. */
export const vendorRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const read = [outletAccess, requireRole('cashier')], write = [outletAccess, requireRole('manager')];
  const base = '/outlets/:outletId/vendors', tag = ['vendors'];

  app.get(base, { preHandler: read, schema: { tags: tag, params: OutletParams } }, async (req, reply) =>
    cachedReply(req, reply, 'vendors', `list:${req.outlet.id}`, 120, () => withTenant(req.auth.tenantId, (trx) => trx.selectFrom('vendors').select(['id', 'name', 'phone', 'contactPerson', 'category', 'gstin'])
      // What we owe them (billed less paid) and how many orders are still open with them.
      .select(sql<number>`(coalesce((select sum(amount_paise) from purchase_receipts r where r.vendor_id = vendors.id), 0) - coalesce((select sum(amount_paise) from vendor_payments x where x.vendor_id = vendors.id), 0))::int`.as('payablePaise'))
      .select(sql<number>`(select count(*) from purchase_orders p where p.vendor_id = vendors.id and p.status in ('ordered', 'partial'))::int`.as('openOrders'))
      .where('archivedAt', 'is', null).orderBy(sql`lower(name)`).limit(500).execute())));

  app.post(base, { preHandler: write, schema: { tags: tag, params: OutletParams, body: Type.Object({ id: Type.Optional(Type.String({ format: 'uuid' })), ...Fields }) } }, async (req, reply) => {
    const b = req.body;
    const row = await withTenant(req.auth.tenantId, (trx) => trx.insertInto('vendors').values({
      id: b.id ?? uuidv7(), tenantId: req.auth.tenantId, name: b.name.trim(), phone: b.phone ?? null, contactPerson: b.contactPerson ?? null, category: b.category ?? null,
      gstin: b.gstin ?? null, address: b.address ?? null, notes: b.notes ?? null,
    }).returningAll().executeTakeFirstOrThrow());
    return reply.code(201).send(row);
  });

  // The vendor plus what has been bought from them (from stock receipts that named them).
  app.get(`${base}/:vendorId`, { preHandler: read, schema: { tags: tag, params: OutletIdParams('vendorId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const v = await trx.selectFrom('vendors').selectAll().where('id', '=', req.params.vendorId).where('archivedAt', 'is', null).executeTakeFirst();
      if (!v) throw notFound('Vendor');
      const purchases = await trx.selectFrom('stockMovements as m').innerJoin('menuItems as i', 'i.id', 'm.itemId')
        .select(['m.id', 'i.name as itemName', 'i.unit', 'm.qtyDelta as qty', 'm.unitCostPaise', 'm.createdAt'])
        .where('m.vendorId', '=', v.id).where('m.kind', '=', 'purchase').orderBy('m.createdAt', 'desc').limit(50).execute();
      const spent = purchases.reduce((a, p) => a + Math.round(p.qty * (p.unitCostPaise ?? 0)), 0);
      return { ...v, purchases, spentPaise: spent };
    }));

  app.patch(`${base}/:vendorId`, { preHandler: write, schema: { tags: tag, params: OutletIdParams('vendorId'), body: Type.Partial(Type.Object(Fields)) } }, async (req) => {
    const row = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('vendors').set(clean(req.body)).where('id', '=', req.params.vendorId).where('archivedAt', 'is', null).returningAll().executeTakeFirst());
    if (!row) throw notFound('Vendor');
    return row;
  });

  // Archived, not deleted: past stock receipts keep pointing at them.
  app.delete(`${base}/:vendorId`, { preHandler: write, schema: { tags: tag, params: OutletIdParams('vendorId') } }, async (req, reply) => {
    const r = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('vendors').set({ archivedAt: new Date() }).where('id', '=', req.params.vendorId).where('archivedAt', 'is', null).executeTakeFirst());
    if (!r.numUpdatedRows) throw notFound('Vendor');
    return reply.code(204).send();
  });
};
