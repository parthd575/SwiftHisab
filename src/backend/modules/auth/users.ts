import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { ROLES, roleAtLeast, uuidv7, type Role } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { withTenant, type Trx } from '../../lib/db.ts';
import { forbidden, notFound } from '../../lib/errors.ts';
import { hashSecret } from '../../lib/password.ts';
import { clean, Uuid } from '../../lib/schemas.ts';
import { requireRole } from '../../plugins/auth.ts';

const RoleSchema = Type.Union(ROLES.map((r) => Type.Literal(r)));
const Pin = Type.String({ pattern: '^[0-9]{4,6}$' });

/** Owners can grant any role; managers can only manage roles strictly below their own. */
function assertCanGrant(actor: Role, target: Role) {
  if (actor === 'owner') return;
  if (!(roleAtLeast(actor, 'manager') && !roleAtLeast(target, actor))) {
    throw forbidden('insufficient_role', `A ${actor} cannot assign the ${target} role`);
  }
}

async function setOutlets(trx: Trx, tenantId: string, userId: string, outletIds: string[]) {
  await trx.deleteFrom('userOutlets').where('userId', '=', userId).execute();
  if (outletIds.length) {
    await trx.insertInto('userOutlets').values(outletIds.map((outletId) => ({ tenantId, userId, outletId }))).execute();
  }
}

const userCols = ['id', 'name', 'email', 'staffCode', 'role', 'active', 'createdAt'] as const;

export const userRoutes: FastifyPluginAsyncTypebox = async (app) => {
  app.get('/users', { preHandler: requireRole('manager'), schema: { tags: ['users'] } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const users = await trx.selectFrom('users').select(userCols).orderBy('createdAt').execute();
      const links = await trx.selectFrom('userOutlets').select(['userId', 'outletId']).execute();
      return users.map((u) => ({ ...u, outletIds: links.filter((l) => l.userId === u.id).map((l) => l.outletId) }));
    }));

  app.post('/users', {
    preHandler: requireRole('manager'),
    schema: {
      tags: ['users'],
      body: Type.Object({
        id: Type.Optional(Uuid),
        name: Type.String({ minLength: 1, maxLength: 100 }),
        role: RoleSchema,
        staffCode: Type.Optional(Type.String({ pattern: '^[A-Za-z0-9]{1,20}$' })),
        pin: Type.Optional(Pin),
        email: Type.Optional(Type.String({ format: 'email' })),
        password: Type.Optional(Type.String({ minLength: 10, maxLength: 200 })),
        outletIds: Type.Array(Uuid, { default: [] }),
      }),
    },
  }, async (req, reply) => {
    const b = req.body;
    assertCanGrant(req.auth.role, b.role);
    const id = b.id ?? uuidv7();
    const [pinHash, passwordHash] = await Promise.all([
      b.pin ? hashSecret(b.pin) : null, b.password ? hashSecret(b.password) : null,
    ]);
    const created = await withTenant(req.auth.tenantId, async (trx) => {
      await trx.insertInto('users').values({
        id, tenantId: req.auth.tenantId, name: b.name, role: b.role, staffCode: b.staffCode ?? null,
        email: b.email?.toLowerCase() ?? null, pinHash, passwordHash, lockedUntil: null,
      }).execute();
      await setOutlets(trx, req.auth.tenantId, id, b.outletIds);
      await audit(trx, { tenantId: req.auth.tenantId, actorId: req.auth.userId, action: 'user.created', entityType: 'user', entityId: id, data: { role: b.role } });
      return trx.selectFrom('users').select(userCols).where('id', '=', id).executeTakeFirstOrThrow();
    });
    return reply.code(201).send({ ...created, outletIds: b.outletIds });
  });

  app.patch('/users/:userId', {
    preHandler: requireRole('manager'),
    schema: {
      tags: ['users'],
      params: Type.Object({ userId: Uuid }),
      body: Type.Object({
        name: Type.Optional(Type.String({ minLength: 1 })),
        role: Type.Optional(RoleSchema),
        active: Type.Optional(Type.Boolean()),
        pin: Type.Optional(Pin),
        outletIds: Type.Optional(Type.Array(Uuid)),
      }),
    },
  }, async (req) => {
    const b = req.body;
    return withTenant(req.auth.tenantId, async (trx) => {
      const target = await trx.selectFrom('users').select(['id', 'role']).where('id', '=', req.params.userId).forUpdate().executeTakeFirst();
      if (!target) throw notFound('User');
      assertCanGrant(req.auth.role, target.role);
      if (b.role) assertCanGrant(req.auth.role, b.role);
      const fields = clean({
        name: b.name, role: b.role, active: b.active,
        pinHash: b.pin ? await hashSecret(b.pin) : undefined,
        ...(b.pin ? { failedAttempts: 0, lockedUntil: null } : {}),
      });
      if (Object.keys(fields).length) await trx.updateTable('users').set(fields).where('id', '=', target.id).execute();   // an outlets-only change has nothing to set
      if (b.outletIds) await setOutlets(trx, req.auth.tenantId, target.id, b.outletIds);
      if (b.active === false) {
        await trx.updateTable('refreshTokens').set({ revokedAt: new Date() }).where('userId', '=', target.id).where('revokedAt', 'is', null).execute();
      }
      await audit(trx, { tenantId: req.auth.tenantId, actorId: req.auth.userId, action: 'user.updated', entityType: 'user', entityId: target.id,
        data: { fields: Object.keys(b), pinChanged: !!b.pin } });
      return trx.selectFrom('users').select(userCols).where('id', '=', target.id).executeTakeFirstOrThrow();
    });
  });
};
