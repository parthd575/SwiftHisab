import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { withTenant } from '../../lib/db.ts';
import { notFound, unprocessable } from '../../lib/errors.ts';
import { OutletIdParams, OutletParams } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';
import { audit } from '../../lib/audit.ts';
import { moveStock } from './service.ts';

/** Stock levels and movements. Selling deducts automatically (at invoice); this is for receiving goods and fixing counts. */
export const stockRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const read = [outletAccess, requireRole('cashier')], write = [outletAccess, requireRole('manager')];
  const base = '/outlets/:outletId';

  app.get(`${base}/stock`, {
    preHandler: read,
    schema: { tags: ['stock'], params: OutletParams, querystring: Type.Object({ low: Type.Optional(Type.Boolean()) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    let q = trx.selectFrom('menuItems').select(['id', 'name', 'unit', 'barcode', 'stockQty', 'reorderLevel', 'purchasePricePaise', 'basePricePaise', 'mrpPaise', 'categoryId', 'kind'])
      .where('outletId', '=', req.outlet.id).where('archivedAt', 'is', null).where('trackStock', '=', true).orderBy('name');
    if (req.query.low) q = q.where(sql<boolean>`stock_qty <= coalesce(reorder_level, 0)`);
    return q.execute();
  }));

  app.get(`${base}/items/:itemId/movements`, { preHandler: read, schema: { tags: ['stock'], params: OutletIdParams('itemId') } }, async (req) =>
    withTenant(req.auth.tenantId, (trx) => trx.selectFrom('stockMovements').select(['id', 'kind', 'qtyDelta', 'unitCostPaise', 'vendorId', 'orderId', 'note', 'createdAt'])
      .where('itemId', '=', req.params.itemId).where('outletId', '=', req.outlet.id).orderBy('createdAt', 'desc').limit(50).execute()));

  app.post(`${base}/stock/movements`, {
    preHandler: write,
    schema: { tags: ['stock'], params: OutletParams, body: Type.Object({
      itemId: Type.String({ format: 'uuid' }),
      kind: Type.Union([Type.Literal('opening'), Type.Literal('purchase'), Type.Literal('adjust')]),
      // purchase/opening add stock (positive); adjust may be negative (breakage, count correction).
      qty: Type.Number({ minimum: -99999, maximum: 99999 }),
      unitCostPaise: Type.Optional(Type.Integer({ minimum: 0 })),
      note: Type.Optional(Type.String({ maxLength: 200 })),
      vendorId: Type.Optional(Type.String({ format: 'uuid' })),   // who the goods came from (purchases)
    }) },
  }, async (req, reply) => {
    const b = req.body;
    if (b.qty === 0) throw unprocessable('invalid_quantity', 'Quantity cannot be zero');
    if (b.kind !== 'adjust' && b.qty < 0) throw unprocessable('invalid_quantity', 'Received stock must be a positive quantity');
    const out = await withTenant(req.auth.tenantId, async (trx) => {
      const item = await trx.selectFrom('menuItems').select(['id', 'name', 'unit', 'trackStock']).where('id', '=', b.itemId).where('outletId', '=', req.outlet.id).where('archivedAt', 'is', null).executeTakeFirst();
      if (!item) throw notFound('Item');
      if (Math.abs(Math.round(b.qty * 1000) / 1000 - b.qty) > 1e-9) throw unprocessable('invalid_quantity', 'At most 3 decimal places');
      // Receiving stock for an item that was not tracked starts tracking it.
      if (b.vendorId) {
        if (b.kind !== 'purchase') throw unprocessable('vendor_not_applicable', 'A vendor can only be set on received stock');
        const v = await trx.selectFrom('vendors').select('id').where('id', '=', b.vendorId).where('archivedAt', 'is', null).executeTakeFirst();
        if (!v) throw notFound('Vendor');
      }
      if (!item.trackStock) await trx.updateTable('menuItems').set({ trackStock: true }).where('id', '=', item.id).execute();
      const stockQty = await moveStock(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, itemId: item.id, kind: b.kind, qtyDelta: b.qty, unitCostPaise: b.unitCostPaise, vendorId: b.vendorId, note: b.note, userId: req.auth.userId });
      if (b.kind === 'purchase' && b.unitCostPaise !== undefined) await trx.updateTable('menuItems').set({ purchasePricePaise: b.unitCostPaise }).where('id', '=', item.id).execute();
      if (b.kind === 'adjust') await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'stock.adjusted', entityType: 'item', entityId: item.id, data: { qty: b.qty, note: b.note ?? null } });
      return { itemId: item.id, stockQty };
    });
    return reply.code(201).send(out);
  });
};
