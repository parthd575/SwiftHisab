import { Type } from '@sinclair/typebox';
import { sql } from 'kysely';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { uuidv7 } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { withTenant, type Trx } from '../../lib/db.ts';
import { notFound } from '../../lib/errors.ts';
import { assertInOutlet } from '../../lib/guards.ts';
import { clean, Names, OutletIdParams, OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';
import { cachedReply } from '../../lib/cache.ts';
import { isKirana } from '../stock/service.ts';

const GST_RATES = [0, 250, 500, 1200, 1800, 2800].map((r) => Type.Literal(r));
const VegType = Type.Union(['veg', 'non_veg', 'egg', 'jain'].map((v) => Type.Literal(v)));
const GroupKind = Type.Union(['dietary', 'addon', 'variant'].map((v) => Type.Literal(v)));
const j = (v: unknown) => JSON.stringify(v ?? {});

const ModifierInput = Type.Object({
  id: Type.Optional(Uuid),
  name: Type.String({ minLength: 1, maxLength: 80 }),
  names: Type.Optional(Names),
  priceDeltaPaise: Type.Optional(Type.Integer()),
  sort: Type.Optional(Type.Integer()),
});

async function itemGroupIds(trx: Trx, itemId: string): Promise<string[]> {
  const rows = await trx.selectFrom('itemModifierGroups').select('groupId').where('itemId', '=', itemId).execute();
  return rows.map((r) => r.groupId);
}

async function setItemGroups(trx: Trx, tenantId: string, outletId: string, itemId: string, groupIds: string[]) {
  await assertInOutlet(trx, 'modifierGroups', groupIds, outletId);
  await trx.deleteFrom('itemModifierGroups').where('itemId', '=', itemId).execute();
  if (groupIds.length) {
    await trx.insertInto('itemModifierGroups').values([...new Set(groupIds)].map((groupId) => ({ tenantId, itemId, groupId }))).execute();
  }
}

export const catalogRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const read = [outletAccess];
  const write = [outletAccess, requireRole('manager')];
  const base = '/outlets/:outletId';

  // ------------------------------------------------------------ categories
  app.get(`${base}/categories`, { preHandler: read, schema: { tags: ['catalog'], params: OutletParams } }, async (req, reply) =>
    cachedReply(req, reply, 'catalog', `categories:${req.outlet.id}`, 300, () => withTenant(req.auth.tenantId, (trx) => trx.selectFrom('categories').selectAll()
      .where('outletId', '=', req.outlet.id).where('archivedAt', 'is', null).orderBy('sort').orderBy('name').execute())));

  app.post(`${base}/categories`, {
    preHandler: write,
    schema: { tags: ['catalog'], params: OutletParams, body: Type.Object({
      id: Type.Optional(Uuid), name: Type.String({ minLength: 1, maxLength: 80 }), names: Type.Optional(Names), sort: Type.Optional(Type.Integer()),
    }) },
  }, async (req, reply) => reply.code(201).send(await withTenant(req.auth.tenantId, (trx) =>
    trx.insertInto('categories').values({
      id: req.body.id ?? uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, name: req.body.name,
      names: j(req.body.names), sort: req.body.sort ?? 0, archivedAt: null,
    }).returningAll().executeTakeFirstOrThrow())));

  app.patch(`${base}/categories/:categoryId`, {
    preHandler: write,
    schema: { tags: ['catalog'], params: OutletIdParams('categoryId'), body: Type.Object({
      name: Type.Optional(Type.String({ minLength: 1 })), names: Type.Optional(Names), sort: Type.Optional(Type.Integer()),
    }) },
  }, async (req) => {
    const { names, ...rest } = req.body;
    const row = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('categories')
      .set(clean({ ...rest, names: names ? j(names) : undefined })).where('id', '=', req.params.categoryId).where('outletId', '=', req.outlet.id).returningAll().executeTakeFirst());
    if (!row) throw notFound('Category');
    return row;
  });

  app.delete(`${base}/categories/:categoryId`, { preHandler: write, schema: { tags: ['catalog'], params: OutletIdParams('categoryId') } }, async (req, reply) => {
    const r = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('categories').set({ archivedAt: new Date() })
      .where('id', '=', req.params.categoryId).where('outletId', '=', req.outlet.id).executeTakeFirst());
    if (!r.numUpdatedRows) throw notFound('Category');
    return reply.code(204).send();
  });

  // ------------------------------------------------------------ modifier groups
  const listGroups = (trx: Trx, outletId: string) => trx.selectFrom('modifierGroups').selectAll()
    .where('outletId', '=', outletId).where('archivedAt', 'is', null).orderBy('name').execute()
    .then(async (groups) => {
      const mods = groups.length ? await trx.selectFrom('modifiers').selectAll().where('groupId', 'in', groups.map((g) => g.id)).orderBy('sort').orderBy('name').execute() : [];
      return groups.map((g) => ({ ...g, modifiers: mods.filter((m) => m.groupId === g.id) }));
    });

  app.get(`${base}/modifier-groups`, { preHandler: read, schema: { tags: ['catalog'], params: OutletParams } }, async (req, reply) =>
    cachedReply(req, reply, 'catalog', `groups:${req.outlet.id}`, 300, () => withTenant(req.auth.tenantId, (trx) => listGroups(trx, req.outlet.id))));

  app.post(`${base}/modifier-groups`, {
    preHandler: write,
    schema: { tags: ['catalog'], params: OutletParams, body: Type.Object({
      id: Type.Optional(Uuid), name: Type.String({ minLength: 1, maxLength: 80 }), kind: Type.Optional(GroupKind),
      minSelect: Type.Optional(Type.Integer({ minimum: 0 })), maxSelect: Type.Optional(Type.Integer({ minimum: 1 })),
      modifiers: Type.Array(ModifierInput, { minItems: 1 }),
    }) },
  }, async (req, reply) => {
    const b = req.body;
    const id = b.id ?? uuidv7();
    const result = await withTenant(req.auth.tenantId, async (trx) => {
      await trx.insertInto('modifierGroups').values({
        id, tenantId: req.auth.tenantId, outletId: req.outlet.id, name: b.name, kind: b.kind ?? 'addon',
        minSelect: b.minSelect ?? 0, maxSelect: b.maxSelect ?? 1, archivedAt: null,
      }).execute();
      await trx.insertInto('modifiers').values(b.modifiers.map((m, i) => ({
        id: m.id ?? uuidv7(), tenantId: req.auth.tenantId, groupId: id, name: m.name, names: j(m.names),
        priceDeltaPaise: m.priceDeltaPaise ?? 0, sort: m.sort ?? i,
      }))).execute();
      return (await listGroups(trx, req.outlet.id)).find((g) => g.id === id);
    });
    return reply.code(201).send(result);
  });

  app.patch(`${base}/modifier-groups/:groupId`, {
    preHandler: write,
    schema: { tags: ['catalog'], params: OutletIdParams('groupId'), body: Type.Object({
      name: Type.Optional(Type.String({ minLength: 1 })), kind: Type.Optional(GroupKind),
      minSelect: Type.Optional(Type.Integer({ minimum: 0 })), maxSelect: Type.Optional(Type.Integer({ minimum: 1 })),
    }) },
  }, async (req) => {
    const row = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('modifierGroups').set(clean(req.body))
      .where('id', '=', req.params.groupId).where('outletId', '=', req.outlet.id).returningAll().executeTakeFirst());
    if (!row) throw notFound('Modifier group');
    return row;
  });

  app.delete(`${base}/modifier-groups/:groupId`, { preHandler: write, schema: { tags: ['catalog'], params: OutletIdParams('groupId') } }, async (req, reply) => {
    const r = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('modifierGroups').set({ archivedAt: new Date() })
      .where('id', '=', req.params.groupId).where('outletId', '=', req.outlet.id).executeTakeFirst());
    if (!r.numUpdatedRows) throw notFound('Modifier group');
    return reply.code(204).send();
  });

  app.post(`${base}/modifier-groups/:groupId/modifiers`, {
    preHandler: write,
    schema: { tags: ['catalog'], params: OutletIdParams('groupId'), body: ModifierInput },
  }, async (req, reply) => reply.code(201).send(await withTenant(req.auth.tenantId, async (trx) => {
    await assertInOutlet(trx, 'modifierGroups', [req.params.groupId], req.outlet.id);
    const m = req.body;
    return trx.insertInto('modifiers').values({
      id: m.id ?? uuidv7(), tenantId: req.auth.tenantId, groupId: req.params.groupId, name: m.name, names: j(m.names),
      priceDeltaPaise: m.priceDeltaPaise ?? 0, sort: m.sort ?? 0,
    }).returningAll().executeTakeFirstOrThrow();
  })));

  app.patch(`${base}/modifiers/:modifierId`, {
    preHandler: write,
    schema: { tags: ['catalog'], params: OutletIdParams('modifierId'), body: Type.Object({
      name: Type.Optional(Type.String({ minLength: 1 })), names: Type.Optional(Names),
      priceDeltaPaise: Type.Optional(Type.Integer()), sort: Type.Optional(Type.Integer()),
    }) },
  }, async (req) => {
    const { names, ...rest } = req.body;
    const row = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('modifiers').set(clean({ ...rest, names: names ? j(names) : undefined }))
      .where('id', '=', req.params.modifierId)
      .where('groupId', 'in', trx.selectFrom('modifierGroups').select('id').where('outletId', '=', req.outlet.id))
      .returningAll().executeTakeFirst());
    if (!row) throw notFound('Modifier');
    return row;
  });

  app.delete(`${base}/modifiers/:modifierId`, { preHandler: write, schema: { tags: ['catalog'], params: OutletIdParams('modifierId') } }, async (req, reply) => {
    const r = await withTenant(req.auth.tenantId, (trx) => trx.deleteFrom('modifiers').where('id', '=', req.params.modifierId)
      .where('groupId', 'in', trx.selectFrom('modifierGroups').select('id').where('outletId', '=', req.outlet.id)).executeTakeFirst());
    if (!r.numDeletedRows) throw notFound('Modifier');
    return reply.code(204).send();
  });

  // ------------------------------------------------------------ items
  const ItemFields = {
    name: Type.String({ minLength: 1, maxLength: 120 }),
    names: Type.Optional(Names),
    description: Type.Optional(Type.String({ maxLength: 500 })),
    categoryId: Type.Optional(Type.Union([Uuid, Type.Null()])),
    stationId: Type.Optional(Type.Union([Uuid, Type.Null()])),
    basePricePaise: Type.Integer({ minimum: 0 }),
    gstRateBps: Type.Optional(Type.Union(GST_RATES)),
    hsnSac: Type.Optional(Type.String({ pattern: '^[0-9]{4,8}$' })),
    vegType: Type.Optional(VegType),
    sort: Type.Optional(Type.Integer()),
    isFavourite: Type.Optional(Type.Boolean()),
    // Retail / service catalogue
    kind: Type.Optional(Type.Union(['dish', 'product', 'service', 'part'].map((k) => Type.Literal(k)))),
    unit: Type.Optional(Type.Union(['pc', 'kg', 'g', 'l', 'ml', 'm', 'dozen', 'pack', 'box', 'hr'].map((u) => Type.Literal(u)))),
    barcode: Type.Optional(Type.Union([Type.String({ minLength: 4, maxLength: 40 }), Type.Null()])),
    mrpPaise: Type.Optional(Type.Union([Type.Integer({ minimum: 0 }), Type.Null()])),
    purchasePricePaise: Type.Optional(Type.Union([Type.Integer({ minimum: 0 }), Type.Null()])),
    trackStock: Type.Optional(Type.Boolean()),
    reorderLevel: Type.Optional(Type.Union([Type.Number({ minimum: 0 }), Type.Null()])),
    modifierGroupIds: Type.Optional(Type.Array(Uuid)),
  };

  app.get(`${base}/items`, {
    preHandler: read,
    schema: { tags: ['catalog'], params: OutletParams, querystring: Type.Object({ categoryId: Type.Optional(Uuid), includeArchived: Type.Optional(Type.Boolean()) }) },
  }, async (req, reply) => cachedReply(req, reply, 'catalog', `items:${req.outlet.id}:${req.query.categoryId ?? ''}:${req.query.includeArchived ? 1 : 0}`, 120, () => withTenant(req.auth.tenantId, async (trx) => {
    let q = trx.selectFrom('menuItems').selectAll().where('outletId', '=', req.outlet.id).orderBy('sort').orderBy('name');
    if (!req.query.includeArchived) q = q.where('archivedAt', 'is', null);
    if (req.query.categoryId) q = q.where('categoryId', '=', req.query.categoryId);
    const items = await q.execute();
    const links = items.length ? await trx.selectFrom('itemModifierGroups').select(['itemId', 'groupId']).where('itemId', 'in', items.map((i) => i.id)).execute() : [];
    return items.map((i) => ({ ...i, modifierGroupIds: links.filter((l) => l.itemId === i.id).map((l) => l.groupId) }));
  })));

  app.post(`${base}/items`, {
    preHandler: write,
    schema: { tags: ['catalog'], params: OutletParams, body: Type.Object({ id: Type.Optional(Uuid), ...ItemFields }) },
  }, async (req, reply) => {
    const b = req.body;
    const id = b.id ?? uuidv7();
    const item = await withTenant(req.auth.tenantId, async (trx) => {
      if (b.categoryId) await assertInOutlet(trx, 'categories', [b.categoryId], req.outlet.id);
      if (b.stationId) await assertInOutlet(trx, 'stations', [b.stationId], req.outlet.id);
      const row = await trx.insertInto('menuItems').values({
        id, tenantId: req.auth.tenantId, outletId: req.outlet.id, categoryId: b.categoryId ?? null, stationId: b.stationId ?? null,
        name: b.name, names: j(b.names), description: b.description ?? null, basePricePaise: b.basePricePaise,
        gstRateBps: b.gstRateBps ?? 500, hsnSac: b.hsnSac ?? '9963', vegType: b.vegType ?? 'veg', sort: b.sort ?? 0, isFavourite: b.isFavourite ?? false, archivedAt: null,
        kind: b.kind ?? 'dish', unit: b.unit ?? 'pc', barcode: b.barcode ?? null, mrpPaise: b.mrpPaise ?? null, purchasePricePaise: b.purchasePricePaise ?? null,
        trackStock: (b.kind === 'product' && await isKirana(trx, req.auth.tenantId)) || (b.trackStock ?? false), reorderLevel: b.reorderLevel ?? null,
      }).returningAll().executeTakeFirstOrThrow();
      await setItemGroups(trx, req.auth.tenantId, req.outlet.id, id, b.modifierGroupIds ?? []);
      return { ...row, modifierGroupIds: b.modifierGroupIds ?? [] };
    });
    return reply.code(201).send(item);
  });

  // Change the GST rate of many items at once (all, or one category). Tax-affecting, so owner-only and audited.
  app.post(`${base}/items/bulk-gst`, {
    preHandler: [outletAccess, requireRole('owner')],
    schema: { tags: ['catalog'], params: OutletParams, body: Type.Object({ gstRateBps: Type.Union(GST_RATES), categoryId: Type.Optional(Uuid) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    if (req.body.categoryId) await assertInOutlet(trx, 'categories', [req.body.categoryId], req.outlet.id);
    let q = trx.updateTable('menuItems').set({ gstRateBps: req.body.gstRateBps }).where('outletId', '=', req.outlet.id).where('archivedAt', 'is', null);
    if (req.body.categoryId) q = q.where('categoryId', '=', req.body.categoryId);
    const updated = Number((await q.executeTakeFirst()).numUpdatedRows);
    await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'catalog.bulk_gst', entityType: 'outlet', entityId: req.outlet.id,
      data: { gstRateBps: req.body.gstRateBps, categoryId: req.body.categoryId ?? null, updated } });
    return { updated };
  }));

  app.get(`${base}/items/:itemId`, { preHandler: read, schema: { tags: ['catalog'], params: OutletIdParams('itemId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const row = await trx.selectFrom('menuItems').selectAll().where('id', '=', req.params.itemId).where('outletId', '=', req.outlet.id).executeTakeFirst();
      if (!row) throw notFound('Item');
      return { ...row, modifierGroupIds: await itemGroupIds(trx, row.id) };
    }));

  app.patch(`${base}/items/:itemId`, {
    preHandler: write,
    schema: { tags: ['catalog'], params: OutletIdParams('itemId'), body: Type.Partial(Type.Object(ItemFields)) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const { modifierGroupIds, names, ...rest } = req.body;
    if (rest.categoryId) await assertInOutlet(trx, 'categories', [rest.categoryId], req.outlet.id);
    if (rest.stationId) await assertInOutlet(trx, 'stations', [rest.stationId], req.outlet.id);
    const cur = await trx.selectFrom('menuItems').select('kind').where('id', '=', req.params.itemId).executeTakeFirst();
    if (cur?.kind === 'product' && rest.trackStock === false && await isKirana(trx, req.auth.tenantId)) rest.trackStock = true;   // a kirana store always tracks stock
    const row = await trx.updateTable('menuItems').set(clean({ ...rest, names: names ? j(names) : undefined }))
      .where('id', '=', req.params.itemId).where('outletId', '=', req.outlet.id).returningAll().executeTakeFirst();
    if (!row) throw notFound('Item');
    if (modifierGroupIds) await setItemGroups(trx, req.auth.tenantId, req.outlet.id, row.id, modifierGroupIds);
    return { ...row, modifierGroupIds: await itemGroupIds(trx, row.id) };
  }));

  // 86'ing an item mid-service: any signed-in staff member can toggle availability.
  app.patch(`${base}/items/:itemId/availability`, {
    preHandler: read,
    schema: { tags: ['catalog'], params: OutletIdParams('itemId'), body: Type.Object({ isAvailable: Type.Boolean() }) },
  }, async (req) => {
    const row = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('menuItems').set({ isAvailable: req.body.isAvailable })
      .where('id', '=', req.params.itemId).where('outletId', '=', req.outlet.id).returning(['id', 'isAvailable']).executeTakeFirst());
    if (!row) throw notFound('Item');
    return row;
  });

  app.delete(`${base}/items/:itemId`, { preHandler: write, schema: { tags: ['catalog'], params: OutletIdParams('itemId') } }, async (req, reply) => {
    const r = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('menuItems').set({ archivedAt: new Date() })
      .where('id', '=', req.params.itemId).where('outletId', '=', req.outlet.id).executeTakeFirst());
    if (!r.numUpdatedRows) throw notFound('Item');
    return reply.code(204).send();
  });

  // ------------------------------------------------------------ full menu (single payload for client caching)
  app.get(`${base}/menu`, { preHandler: read, schema: { tags: ['catalog'], params: OutletParams } }, async (req, reply) =>
    cachedReply(req, reply, 'catalog', `menu:${req.outlet.id}`, 60, () => withTenant(req.auth.tenantId, async (trx) => {
      // Most-ordered dishes of the last 30 days feed Quick picks after the owner's pinned ones; computed here so one cached payload serves the screen.
      const popular = await sql<{ id: string }>`select menu_item_id as id from order_items where outlet_id = ${req.outlet.id} and status <> 'voided' and created_at > now() - interval '30 days' group by menu_item_id order by sum(qty) desc limit 8`.execute(trx);
      const [categories, items, groups, links, stations] = await Promise.all([
        trx.selectFrom('categories').selectAll().where('outletId', '=', req.outlet.id).where('archivedAt', 'is', null).orderBy('sort').orderBy('name').execute(),
        trx.selectFrom('menuItems').selectAll().where('outletId', '=', req.outlet.id).where('archivedAt', 'is', null).orderBy('sort').orderBy('name').execute(),
        listGroups(trx, req.outlet.id),
        trx.selectFrom('itemModifierGroups').select(['itemId', 'groupId']).execute(),
        trx.selectFrom('stations').selectAll().where('outletId', '=', req.outlet.id).execute(),
      ]);
      const withGroups = (item: (typeof items)[number]) => ({
        ...item, modifierGroupIds: links.filter((l) => l.itemId === item.id).map((l) => l.groupId),
      });
      return {
        generatedAt: new Date().toISOString(),
        popular: popular.rows.map((r) => r.id),
        stations,
        modifierGroups: groups,
        categories: categories.map((c) => ({ ...c, items: items.filter((i) => i.categoryId === c.id).map(withGroups) })),
        uncategorized: items.filter((i) => !i.categoryId).map(withGroups),
      };
    })));
};
