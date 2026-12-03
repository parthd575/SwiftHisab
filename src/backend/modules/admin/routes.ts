import { randomInt } from 'node:crypto';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import type { FastifyRequest } from 'fastify';
import { sql } from 'kysely';
import { BUSINESS_TYPES, uuidv7 } from '@pos/shared';
import { invalidate } from '../../lib/cache.ts';
import { config } from '../../lib/config.ts';
import { db, withTenant } from '../../lib/db.ts';
import { AppError, notFound, unauthorized } from '../../lib/errors.ts';
import { hashSecret, verifySecret } from '../../lib/password.ts';
import { subscriptionOf } from '../../lib/subscription.ts';
import { clientIp, forget, guess, LIMITS } from '../../lib/throttle.ts';
import { createBusiness } from '../auth/provision.ts';

const TypeEnum = Type.Union(BUSINESS_TYPES.map((t) => Type.Literal(t)));
const Plan = Type.Union([Type.Literal('free'), Type.Literal('pro')]);
const Status = Type.Union(['trial', 'active', 'past_due', 'cancelled'].map((s) => Type.Literal(s)));
const IdParam = Type.Object({ id: Type.String({ format: 'uuid' }) });

interface ClientRow {
  id: string; slug: string; name: string; businessType: 'restaurant' | 'garage' | 'kirana'; plan: 'free' | 'pro';
  subscriptionStatus: 'trial' | 'active' | 'past_due' | 'cancelled'; subscriptionEndsAt: Date; suspendedAt: Date | null;
  contactPhone: string | null; city: string | null; notes: string | null; createdAt: Date;
  staffCount: number; outletCount: number; invoiceCount: number; lastLoginAt: Date | null; ownerName: string | null; ownerEmail: string | null;
}

/** Readable temporary password with no look-alike characters (0/O, 1/l/I). */
const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const tempPassword = () => Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const shape = (r: ClientRow) => ({
  id: r.id, slug: r.slug, name: r.name, businessType: r.businessType, contactPhone: r.contactPhone, city: r.city, notes: r.notes,
  createdAt: r.createdAt, suspended: !!r.suspendedAt, staffCount: r.staffCount, outletCount: r.outletCount, invoiceCount: r.invoiceCount,
  lastLoginAt: r.lastLoginAt, ownerName: r.ownerName, ownerEmail: r.ownerEmail,
  stored: { plan: r.plan, status: r.subscriptionStatus, endsAt: r.subscriptionEndsAt },
  subscription: subscriptionOf({ plan: r.plan, subscriptionStatus: r.subscriptionStatus, subscriptionEndsAt: r.subscriptionEndsAt }),
});

async function clients(id: string | null = null): Promise<ClientRow[]> {
  return (await sql<ClientRow>`select * from admin_clients(${id}::uuid)`.execute(db)).rows;
}
async function mustClient(id: string): Promise<ClientRow> {
  const c = (await clients(id))[0];
  if (!c) throw notFound('Client');
  return c;
}

const IMPERSONATION_MINUTES = 60;

declare module 'fastify' { interface FastifyRequest { admin: { id: string; name: string } } }

async function authenticateAdmin(req: FastifyRequest): Promise<void> {
  try { await req.jwtVerify(); } catch { throw unauthorized('Invalid or expired access token'); }
  if (!req.user.adm) throw unauthorized('Invalid or expired access token');
  const a = (await sql<{ id: string; name: string; active: boolean }>`select * from admin_find_by_id(${req.user.sub}::uuid)`.execute(db)).rows[0];
  if (!a?.active) throw unauthorized('Invalid or expired access token');
  req.admin = { id: a.id, name: a.name };
}

async function record(req: FastifyRequest, clientId: string | null, action: string, detail: Record<string, unknown> = {}) {
  await db.insertInto('platformAudit').values({ id: uuidv7(), adminId: req.admin.id, clientId, action, detail: JSON.stringify({ by: req.admin.name, ...detail }) }).execute();
}

export const adminRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const tag = ['admin'];

  app.post('/login', {
    config: { rateLimit: { max: config.authRateLimitMax, timeWindow: '1 minute' } },
    schema: { tags: tag, body: Type.Object({ email: Type.String({ format: 'email' }), password: Type.String() }) },
  }, async (req) => {
    const email = req.body.email.toLowerCase(), caller = `admin:${clientIp(req)}:${email}`;
    guess(caller, LIMITS.perCaller);
    guess(`admin:${email}`, LIMITS.passwordAccount);
    const a = (await sql<{ id: string; name: string; passwordHash: string; active: boolean }>`select * from admin_find_by_email(${req.body.email})`.execute(db)).rows[0];
    const ok = await verifySecret(req.body.password, a?.passwordHash);
    if (!a || !a.active || !ok) throw unauthorized('Invalid credentials');
    forget(caller); forget(`admin:${email}`);
    // Short-lived, no refresh token: an admin session is a deliberate sitting, and signing in again is cheap.
    const accessToken = app.jwt.sign({ sub: a.id, adm: true } as never, { expiresIn: '8h' });
    return { accessToken, admin: { id: a.id, name: a.name } };
  });

  const guarded: FastifyPluginAsyncTypebox = async (scope) => {
    scope.addHook('preHandler', authenticateAdmin);

    scope.get('/me', { schema: { tags: tag } }, async (req) => req.admin);

    scope.get('/clients', { schema: { tags: tag } }, async () => (await clients()).map(shape));

    scope.get('/clients/:id', { schema: { tags: tag, params: IdParam } }, async (req) => shape(await mustClient(req.params.id)));

    scope.get('/clients/:id/activity', { schema: { tags: tag, params: IdParam } }, async (req) => {
      const rows = await db.selectFrom('platformAudit').select(['id', 'action', 'detail', 'at']).where('clientId', '=', req.params.id).orderBy('at', 'desc').limit(50).execute();
      return rows;
    });

    scope.post('/clients', {
      schema: {
        tags: tag,
        body: Type.Object({
          name: Type.String({ minLength: 2, maxLength: 100 }),
          slug: Type.String({ pattern: '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' }),
          businessType: TypeEnum,
          plan: Type.Optional(Plan),
          trialDays: Type.Optional(Type.Integer({ minimum: 0, maximum: 365 })),
          contactPhone: Type.Optional(Type.String({ maxLength: 20 })),
          city: Type.Optional(Type.String({ maxLength: 60 })),
          gstin: Type.Optional(Type.String({ pattern: '^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$' })),
          owner: Type.Object({ name: Type.String({ minLength: 1 }), email: Type.String({ format: 'email' }) }),
        }),
      },
    }, async (req, reply) => {
      const b = req.body, password = tempPassword();
      const { tenantId } = await createBusiness({
        tenantName: b.name, slug: b.slug, businessType: b.businessType, contactPhone: b.contactPhone, city: b.city, plan: b.plan, trialDays: b.trialDays ?? 14,
        outlet: { name: b.name, ...(b.gstin ? { gstin: b.gstin } : {}), ...(b.city ? { address: b.city } : {}) },
        owner: { name: b.owner.name, email: b.owner.email, passwordHash: await hashSecret(password) },
      }, null);
      await record(req, tenantId, 'client.created', { businessType: b.businessType, slug: b.slug });
      return reply.code(201).send({ client: shape(await mustClient(tenantId)), owner: { email: b.owner.email.toLowerCase(), password } });
    });

    scope.patch('/clients/:id', {
      schema: {
        tags: tag, params: IdParam,
        body: Type.Object({
          name: Type.Optional(Type.String({ minLength: 2, maxLength: 100 })),
          businessType: Type.Optional(TypeEnum),
          force: Type.Optional(Type.Boolean()),
          plan: Type.Optional(Plan),
          subscriptionStatus: Type.Optional(Status),
          extendDays: Type.Optional(Type.Integer({ minimum: 1, maximum: 3650 })),
          subscriptionEndsAt: Type.Optional(Type.String({ format: 'date-time' })),
          suspended: Type.Optional(Type.Boolean()),
          contactPhone: Type.Optional(Type.Union([Type.String({ maxLength: 20 }), Type.Null()])),
          city: Type.Optional(Type.Union([Type.String({ maxLength: 60 }), Type.Null()])),
          notes: Type.Optional(Type.Union([Type.String({ maxLength: 2000 }), Type.Null()])),
        }),
      },
    }, async (req) => {
      const { force, extendDays, ...patch } = req.body;
      const before = await mustClient(req.params.id);
      // Screens, tax defaults and numbering all follow the type, so it is only free to change before the first invoice exists.
      if (patch.businessType && patch.businessType !== before.businessType && before.invoiceCount > 0 && !force) {
        throw new AppError(409, 'type_locked', `This business already has ${before.invoiceCount} invoice(s). Changing its type needs an explicit override.`);
      }
      const next: Record<string, unknown> = { ...patch };
      if (extendDays) {
        // Extend from the later of now and the current end, so paying early never loses days.
        const base = Math.max(Date.now(), before.subscriptionEndsAt.getTime());
        next.subscriptionEndsAt = new Date(base + extendDays * 86_400_000).toISOString();
      }
      if (Object.keys(next).length) await sql`select admin_set_client(${req.params.id}::uuid, ${JSON.stringify(next)}::jsonb)`.execute(db);
      await invalidate(before.id, 'me', 'sub', 'outlet', 'catalog', 'vendors');   // type, plan or suspension changed: drop everything cached for them
      await record(req, before.id, 'client.updated', { changes: { ...next, ...(force ? { force } : {}) }, ...(extendDays ? { extendDays } : {}) });
      return shape(await mustClient(before.id));
    });

    // Super admin full access: a short-lived token that acts as the client's admin (owner). It cannot be refreshed, is
    // stamped with the platform admin's id, and every change made with it is written to the platform audit log.
    scope.post('/clients/:id/impersonate', {
      schema: { tags: tag, params: IdParam, body: Type.Object({ reason: Type.Optional(Type.String({ maxLength: 200 })) }) },
    }, async (req) => {
      const c = await mustClient(req.params.id);
      const ownerId = (await sql<{ id: string | null }>`select admin_owner_id(${c.id}::uuid) as id`.execute(db)).rows[0]?.id;
      if (!ownerId) throw notFound('Owner');
      const accessToken = app.jwt.sign({ sub: ownerId, tid: c.id, role: 'owner', imp: req.admin.id }, { expiresIn: `${IMPERSONATION_MINUTES}m` });
      await record(req, c.id, 'client.impersonated', { reason: req.body.reason ?? null, minutes: IMPERSONATION_MINUTES });
      return { accessToken, expiresIn: IMPERSONATION_MINUTES * 60, client: { id: c.id, name: c.name, businessType: c.businessType } };
    });

    scope.post('/clients/:id/reset-owner-password', { schema: { tags: tag, params: IdParam } }, async (req) => {
      const c = await mustClient(req.params.id), password = tempPassword();
      const ownerId = (await sql<{ id: string | null }>`select admin_reset_owner(${c.id}::uuid, ${await hashSecret(password)}) as id`.execute(db)).rows[0]?.id;
      if (!ownerId) throw notFound('Owner');
      // Whoever was signed in with the old password is signed out.
      await withTenant(c.id, (trx) => trx.deleteFrom('refreshTokens').where('userId', '=', ownerId).execute());
      await record(req, c.id, 'client.owner_password_reset');
      return { email: c.ownerEmail, password };
    });
  };
  await app.register(guarded);
};
