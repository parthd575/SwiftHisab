import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import type { Role } from '@pos/shared';
import { config } from '../../lib/config.ts';
import { audit } from '../../lib/audit.ts';
import { db, withTenant, type Trx } from '../../lib/db.ts';
import { subscriptionOf } from '../../lib/subscription.ts';
import { AppError, notFound, unauthorized } from '../../lib/errors.ts';
import { hashSecret, sha256, verifySecret } from '../../lib/password.ts';
import { cachedReply } from '../../lib/cache.ts';
import { authenticate } from '../../plugins/auth.ts';
import { issueTokens } from './tokens.ts';
import { createBusiness } from './provision.ts';

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

interface LoginRow {
  id: string; tenantId: string; name: string; role: Role; passwordHash?: string | null; pinHash?: string | null;
  active: boolean; failedAttempts: number; lockedUntil: Date | null;
}

const Pin = Type.String({ pattern: '^[0-9]{4,6}$' });

export const authRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const limited = { config: { rateLimit: { max: config.authRateLimitMax, timeWindow: '1 minute' } } };

  async function verifyLogin(user: LoginRow | undefined, secret: string, hash: 'passwordHash' | 'pinHash') {
    const ok = await verifySecret(secret, user?.[hash]);
    if (!user || !user.active) throw unauthorized('Invalid credentials');
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new AppError(423, 'account_locked', 'Too many failed attempts. Try again later.');
    }
    if (!ok) {
      const attempts = user.failedAttempts + 1;
      await withTenant(user.tenantId, (trx) => trx.updateTable('users').set({
        failedAttempts: attempts,
        lockedUntil: attempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      }).where('id', '=', user.id).execute());
      throw unauthorized('Invalid credentials');
    }
    return user;
  }

  async function assertNotSuspended(trx: Trx, tenantId: string) {
    const t = await trx.selectFrom('tenants').select('suspendedAt').where('id', '=', tenantId).executeTakeFirst();
    if (t?.suspendedAt) throw new AppError(403, 'account_suspended', 'This account has been suspended. Contact SwiftHisab support.');
  }

  async function completeLogin(user: LoginRow) {
    return withTenant(user.tenantId, async (trx) => {
      await assertNotSuspended(trx, user.tenantId);
      if (user.failedAttempts > 0) {
        await trx.updateTable('users').set({ failedAttempts: 0, lockedUntil: null }).where('id', '=', user.id).execute();
      }
      await audit(trx, { tenantId: user.tenantId, actorId: user.id, action: 'auth.login' });
      return issueTokens(app, trx, user);
    });
  }

  app.post('/auth/register', {
    ...limited,
    schema: {
      tags: ['auth'],
      body: Type.Object({
        tenantName: Type.String({ minLength: 2, maxLength: 100 }),
        slug: Type.String({ pattern: '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' }),
        outlet: Type.Object({
          name: Type.String({ minLength: 1, maxLength: 100 }),
          address: Type.Optional(Type.String()),
          stateCode: Type.Optional(Type.String({ pattern: '^[0-9]{2}$' })),
          gstin: Type.Optional(Type.String({ pattern: '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$' })),
          fssaiNumber: Type.Optional(Type.String({ pattern: '^[0-9]{14}$' })),
          invoicePrefix: Type.Optional(Type.String({ pattern: '^[A-Z0-9]{1,3}$' })),
        }),
        owner: Type.Object({
          name: Type.String({ minLength: 1 }),
          email: Type.String({ format: 'email' }),
          password: Type.String({ minLength: 10, maxLength: 200 }),
        }),
      }),
    },
  }, async (req, reply) => {
    const b = req.body;
    const passwordHash = await hashSecret(b.owner.password);
    const { tenantId, outletId, ownerId, out: tokens } = await createBusiness(
      { tenantName: b.tenantName, slug: b.slug, outlet: b.outlet, owner: { name: b.owner.name, email: b.owner.email, passwordHash } }, null,
      (trx, ids) => issueTokens(app, trx, { id: ids.ownerId, tenantId: ids.tenantId, role: 'owner' }),
    );
    return reply.code(201).send({ tenantId, outletId, userId: ownerId, ...tokens });
  });

  app.post('/auth/login', {
    ...limited,
    schema: { tags: ['auth'], body: Type.Object({ email: Type.String({ format: 'email' }), password: Type.String() }) },
  }, async (req) => {
    const { rows } = await sql<LoginRow>`select * from auth_find_by_email(${req.body.email})`.execute(db);
    const user = await verifyLogin(rows[0], req.body.password, 'passwordHash');
    return completeLogin(user);
  });

  app.post('/auth/pin-login', {
    ...limited,
    schema: {
      tags: ['auth'],
      body: Type.Object({ tenantSlug: Type.String(), staffCode: Type.String({ minLength: 1, maxLength: 20 }), pin: Pin }),
    },
  }, async (req) => {
    const { rows } = await sql<LoginRow>`select * from auth_find_by_staff(${req.body.tenantSlug}, ${req.body.staffCode})`.execute(db);
    const user = await verifyLogin(rows[0], req.body.pin, 'pinHash');
    return completeLogin(user);
  });

  app.post('/auth/refresh', {
    ...limited,
    schema: { tags: ['auth'], body: Type.Object({ refreshToken: Type.String({ minLength: 40, maxLength: 200 }) }) },
  }, async (req) => {
    const token = req.body.refreshToken;
    const tenantId = token.split('.')[0] ?? '';
    if (!/^[0-9a-f-]{36}$/.test(tenantId)) throw unauthorized('Invalid refresh token');
    const result = await withTenant(tenantId, async (trx) => {
      const row = await trx.selectFrom('refreshTokens').selectAll().where('tokenHash', '=', sha256(token)).forUpdate().executeTakeFirst();
      if (!row || row.expiresAt < new Date()) return 'invalid' as const;
      if (row.revokedAt) {
        // A rotated token was presented again: assume theft and revoke the user's whole session family.
        await trx.updateTable('refreshTokens').set({ revokedAt: new Date() }).where('userId', '=', row.userId).where('revokedAt', 'is', null).execute();
        return 'reuse' as const;
      }
      const user = await trx.selectFrom('users').select(['id', 'tenantId', 'role', 'active']).where('id', '=', row.userId).executeTakeFirst();
      if (!user?.active) return 'invalid' as const;
      await assertNotSuspended(trx, user.tenantId);
      await trx.updateTable('refreshTokens').set({ revokedAt: new Date() }).where('id', '=', row.id).execute();
      return issueTokens(app, trx, user);
    });
    if (result === 'invalid') throw unauthorized('Invalid refresh token');
    if (result === 'reuse') throw unauthorized('Refresh token reuse detected; session revoked');
    return result;
  });

  app.post('/auth/logout', {
    schema: { tags: ['auth'], body: Type.Object({ refreshToken: Type.String() }) },
  }, async (req, reply) => {
    const token = req.body.refreshToken;
    const tenantId = token.split('.')[0] ?? '';
    if (/^[0-9a-f-]{36}$/.test(tenantId)) {
      await withTenant(tenantId, (trx) => trx.updateTable('refreshTokens').set({ revokedAt: new Date() })
        .where('tokenHash', '=', sha256(token)).where('revokedAt', 'is', null).execute());
    }
    return reply.code(204).send();
  });

  // Plan, status and days remaining.
  app.get('/subscription', { preHandler: authenticate, schema: { tags: ['auth'] } }, async (req, reply) => cachedReply(req, reply, 'sub', 'status', 30, () => withTenant(req.auth.tenantId, async (trx) => {
    const sub = subscriptionOf(await trx.selectFrom('tenants').select(['plan', 'subscriptionStatus', 'subscriptionEndsAt']).where('id', '=', req.auth.tenantId).executeTakeFirstOrThrow());
    // The account a subscription belongs to is known by its admin's sign-in email (the business itself has none).
    const admin = await trx.selectFrom('users').select('email').where('role', '=', 'owner').where('email', 'is not', null).orderBy('createdAt').executeTakeFirst();
    return { ...sub, accountEmail: admin?.email ?? null };
  })));

  app.get('/me', { preHandler: authenticate, schema: { tags: ['auth'] } }, async (req, reply) => {
    return cachedReply(req, reply, 'me', `${req.auth.userId}:${req.auth.imp ? 'imp' : 'user'}`, 120, () => withTenant(req.auth.tenantId, async (trx) => {
      const user = await trx.selectFrom('users').select(['id', 'name', 'email', 'staffCode', 'role', 'active'])
        .where('id', '=', req.auth.userId).executeTakeFirst();
      if (!user) throw notFound('User');
      const outlets = user.role === 'owner'
        ? await trx.selectFrom('outlets').select(['id', 'name']).execute()
        : await trx.selectFrom('outlets').innerJoin('userOutlets', 'userOutlets.outletId', 'outlets.id')
            .select(['outlets.id', 'outlets.name']).where('userOutlets.userId', '=', user.id).execute();
      const tenant = await trx.selectFrom('tenants').select(['slug', 'businessType']).where('id', '=', req.auth.tenantId).executeTakeFirst();
      return { ...user, tenantId: req.auth.tenantId, tenantSlug: tenant?.slug ?? null, businessType: tenant?.businessType ?? 'restaurant', outlets, impersonating: !!req.auth.imp };
    }));
  });
};
