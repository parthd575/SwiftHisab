import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { mergeSettings, uuidv7 } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { withTenant } from '../../lib/db.ts';
import { forbidden } from '../../lib/errors.ts';
import { clean, OutletParams, Uuid } from '../../lib/schemas.ts';
import { cachedReply } from '../../lib/cache.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';

const Gstin = Type.String({ pattern: '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$' });
const Fssai = Type.String({ pattern: '^[0-9]{14}$' });
const Prefix = Type.String({ pattern: '^[A-Z0-9]{1,3}$' });

const Bool = Type.Boolean();
const Int = (min: number, max: number) => Type.Integer({ minimum: min, maximum: max });
const SettingsPatch = Type.Object({
  print: Type.Optional(Type.Partial(Type.Object({
    paperMm: Type.Union([Type.Literal(58), Type.Literal(80)]), showLogo: Bool, showPhone: Bool, showGstin: Bool, showFssai: Bool, showHsn: Bool, showTaxBreakup: Bool,
    header: Type.String({ maxLength: 120 }), footer: Type.String({ maxLength: 160 }), copies: Type.Union([Type.Literal(1), Type.Literal(2), Type.Literal(3)]),
    autoPrintBill: Bool, autoPrintKot: Bool, kotFont: Type.Union([Type.Literal('normal'), Type.Literal('large')]),
    marginTop: Int(0, 20), marginBottom: Int(0, 20), marginLeft: Int(0, 8), marginRight: Int(0, 8),
  }))),
  kitchen: Type.Optional(Type.Partial(Type.Object({ warnMin: Int(1, 120), lateMin: Int(1, 240), slowTableMin: Int(5, 300), askGuests: Bool }))),
});

export const outletRoutes: FastifyPluginAsyncTypebox = async (app) => {
  app.get('/outlets', { schema: { tags: ['outlets'] } }, async (req, reply) =>
    cachedReply(req, reply, 'outlet', `list:${req.auth.role === 'owner' ? 'owner' : req.auth.userId}`, 300, () => withTenant(req.auth.tenantId, async (trx) => {
      const q = trx.selectFrom('outlets').selectAll().orderBy('createdAt');
      if (req.auth.role === 'owner') return q.execute();
      return q.where('id', 'in', trx.selectFrom('userOutlets').select('outletId').where('userId', '=', req.auth.userId)).execute();
    })));

  app.post('/outlets', {
    preHandler: requireRole('owner'),
    schema: {
      tags: ['outlets'],
      body: Type.Object({
        id: Type.Optional(Uuid),
        name: Type.String({ minLength: 1, maxLength: 100 }),
        address: Type.Optional(Type.String()),
        stateCode: Type.Optional(Type.String({ pattern: '^[0-9]{2}$' })),
        gstin: Type.Optional(Gstin), fssaiNumber: Type.Optional(Fssai), invoicePrefix: Type.Optional(Prefix),
      }),
    },
  }, async (req, reply) => {
    const b = req.body;
    const id = b.id ?? uuidv7();
    const outlet = await withTenant(req.auth.tenantId, async (trx) => {
      const o = await trx.insertInto('outlets').values({
        id, tenantId: req.auth.tenantId, name: b.name, address: b.address ?? null, stateCode: b.stateCode ?? '24',
        gstin: b.gstin ?? null, fssaiNumber: b.fssaiNumber ?? null, invoicePrefix: b.invoicePrefix ?? 'A', upiVpa: null,
      }).returningAll().executeTakeFirstOrThrow();
      await audit(trx, { tenantId: req.auth.tenantId, outletId: id, actorId: req.auth.userId, action: 'outlet.created', entityType: 'outlet', entityId: id });
      return o;
    });
    return reply.code(201).send(outlet);
  });

  app.get('/outlets/:outletId', { preHandler: outletAccess, schema: { tags: ['outlets'], params: OutletParams } },
    async (req) => req.outlet);

  app.patch('/outlets/:outletId', {
    preHandler: [outletAccess, requireRole('manager')],
    schema: {
      tags: ['outlets'],
      params: OutletParams,
      body: Type.Object({
        name: Type.Optional(Type.String({ minLength: 1 })),
        address: Type.Optional(Type.String()),
        upiVpa: Type.Optional(Type.Union([Type.Null(), Type.String({ pattern: '^[A-Za-z0-9._-]{2,}@[A-Za-z0-9]{2,}$' })])), // null removes it
        // Fiscal settings affect legal documents, so only owners may change them.
        gstin: Type.Optional(Gstin), fssaiNumber: Type.Optional(Fssai), invoicePrefix: Type.Optional(Prefix),
        taxMode: Type.Optional(Type.Union([Type.Literal('regular'), Type.Literal('composition')])),
        pricesIncludeTax: Type.Optional(Type.Boolean()),
        // Business profile + preferences: managers may edit. GST defaults and rounding change bill maths, so those stay owner-only.
        phone: Type.Optional(Type.String({ pattern: '^[0-9+ -]{6,20}$' })),
        logo: Type.Optional(Type.String({ maxLength: 400000, pattern: '^data:image/(png|jpeg|webp);base64,' })),
        removeLogo: Type.Optional(Type.Boolean()),
        settings: Type.Optional(SettingsPatch),
        defaultGstBps: Type.Optional(Type.Union([0, 250, 500, 1200, 1800, 2800].map((r) => Type.Literal(r)))),
        roundOff: Type.Optional(Type.Boolean()),
        allowNegativeStock: Type.Optional(Type.Boolean()),
        serviceChargeEnabled: Type.Optional(Type.Boolean()),
        serviceChargeBps: Type.Optional(Type.Integer({ minimum: 0, maximum: 2000 })),
      }),
    },
  }, async (req) => {
    const b = req.body;
    const fiscal = ['gstin', 'fssaiNumber', 'invoicePrefix', 'taxMode', 'pricesIncludeTax', 'serviceChargeEnabled', 'serviceChargeBps', 'defaultGstBps', 'roundOff', 'allowNegativeStock'];
    if (req.auth.role !== 'owner' && fiscal.some((k) => k in b)) {
      throw forbidden('owner_required', 'Only the owner can change tax and billing settings');
    }
    return withTenant(req.auth.tenantId, async (trx) => {
      const { settings, removeLogo, ...rest } = b;
      const merged = settings ? (() => { const cur = mergeSettings(req.outlet.settings); return { print: { ...cur.print, ...settings.print }, kitchen: { ...cur.kitchen, ...settings.kitchen } }; })() : undefined;
      const o = await trx.updateTable('outlets').set(clean({ ...rest, ...(removeLogo ? { logo: null } : {}), settings: merged ? JSON.stringify(merged) : undefined }) as never)
        .where('id', '=', req.outlet.id).returningAll().executeTakeFirstOrThrow();
      await audit(trx, { tenantId: req.auth.tenantId, outletId: o.id, actorId: req.auth.userId, action: 'outlet.updated', entityType: 'outlet', entityId: o.id, data: { ...b, logo: b.logo ? '[image]' : undefined } });
      return o;
    });
  });
};
