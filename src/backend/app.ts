import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import compress from '@fastify/compress';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { config } from './lib/config.ts';
import { uuidv7 } from '@pos/shared';
import { cacheGroupsFor } from './lib/cache-rules.ts';
import { invalidate } from './lib/cache.ts';
import { ApprovalRejected } from './lib/approval.ts';
import { db } from './lib/db.ts';
import { AppError } from './lib/errors.ts';
import { authenticate } from './plugins/auth.ts';
import { assertWritable } from './lib/subscription.ts';
import { clientIp } from './lib/throttle.ts';
import { idempotencyFinish, idempotencyStart } from './plugins/idempotency.ts';
import { adminRoutes } from './modules/admin/routes.ts';
import { authRoutes } from './modules/auth/routes.ts';
import { userRoutes } from './modules/auth/users.ts';
import { outletRoutes } from './modules/outlets/routes.ts';
import { setupRoutes } from './modules/outlets/setup.ts';
import { stockRoutes } from './modules/stock/routes.ts';
import { garageRoutes } from './modules/garage/routes.ts';
import { vendorRoutes } from './modules/vendors/routes.ts';
import { customerRoutes } from './modules/customers/routes.ts';
import { catalogRoutes } from './modules/catalog/routes.ts';
import { historyRoutes } from './modules/history/routes.ts';
import { documentRoutes } from './modules/documents/routes.ts';
import { purchasingRoutes } from './modules/purchasing/routes.ts';
import { translateRoutes } from './modules/translate/routes.ts';
import { orderRoutes } from './modules/orders/routes.ts';
import { kotRoutes } from './modules/orders/kots.ts';
import { billingRoutes } from './modules/billing/routes.ts';
import { webhookRoutes } from './modules/billing/webhooks.ts';
import { reportEngine } from './modules/reports/engine.ts';
import { reportRoutes } from './modules/reports/routes.ts';
import { overviewRoutes } from './modules/reports/overview.ts';

export type App = FastifyInstance<any, any, any, any, TypeBoxTypeProvider>;

const PG_ERRORS: Record<string, [number, string, string]> = {
  '23505': [409, 'conflict', 'A record with these unique values already exists'],
  '23503': [422, 'invalid_reference', 'Referenced record does not exist'],
  '23514': [422, 'constraint_violation', 'A value violates a data constraint'],
  '22P02': [400, 'invalid_input', 'Malformed identifier or value'],
  '42501': [403, 'forbidden', 'Operation not permitted'],
  '23001': [409, 'conflict', 'Record is in use'],
};

export async function buildApp(): Promise<App> {
  const app = Fastify({
    logger: config.logLevel === 'silent' ? false : {
      level: config.logLevel,
      redact: ['req.headers.authorization'],
      ...(config.env === 'development' ? { transport: { target: 'pino-pretty' } } : {}),
    },
    genReqId: () => crypto.randomUUID(),
  }).withTypeProvider<TypeBoxTypeProvider>();

  await app.register(helmet);
  await app.register(compress, { threshold: 1024, encodings: ['br', 'gzip'] });
  await app.register(cors, {
    origin: config.corsOrigin,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['content-type', 'authorization', 'idempotency-key'],
    exposedHeaders: ['idempotent-replayed'],
    maxAge: 86400, // the web app is on another origin: let browsers reuse a preflight (each caps this at its own limit)
  });
  await app.register(rateLimit, { max: 600, timeWindow: '1 minute', keyGenerator: clientIp });
  await app.register(jwt, { secret: config.jwtSecret, sign: { expiresIn: config.accessTokenTtl } });
  await app.register(swagger, {
    openapi: {
      info: { title: 'POS API', version: '0.1.0' },
      components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
      security: [{ bearer: [] }],
    },
  });

  app.decorateRequest('auth', undefined as never);
  app.decorateRequest('outlet', undefined as never);
  app.decorateRequest('idem', undefined as never);

  app.setErrorHandler(async (err: FastifyError | AppError, req, reply) => {
    if (err instanceof ApprovalRejected) await err.record().catch((e) => req.log.error(e, 'could not count a failed approval'));
    let status = 500, code = 'internal_error', detail = 'Internal server error';
    if (err instanceof AppError) {
      ({ status, code } = err); detail = err.message;
    } else if ((err as FastifyError).validation) {
      status = 400; code = 'validation_failed'; detail = err.message;
    } else if (typeof (err as FastifyError).statusCode === 'number' && (err as FastifyError).statusCode! < 500) {
      status = (err as FastifyError).statusCode!; code = (err as FastifyError).code?.toLowerCase() ?? 'bad_request'; detail = err.message;
    } else {
      const mapped = PG_ERRORS[(err as { code?: string }).code ?? ''];
      if (mapped) [status, code, detail] = mapped;
      else req.log.error(err);
    }
    return reply.code(status).type('application/problem+json').send({
      type: `https://pos.local/errors/${code}`, title: code, status, code, detail, requestId: req.id,
    });
  });

  app.get('/health', async () => ({ status: 'ok' }));
  app.get('/v1/health', async () => ({ status: 'ok' })); // the web app's online check: it only knows the /v1 base
  app.get('/health/ready', async () => {
    await db.selectFrom('tenants').select('id').limit(0).execute().catch(() => undefined);
    return { status: 'ready' };
  });
  app.get('/docs/openapi.json', async () => app.swagger());

  // Public routes.
  await app.register(authRoutes, { prefix: '/v1' });
  await app.register(webhookRoutes, { prefix: '/v1' });
  // Platform admin (SwiftHisab staff): its own token type, never accepted on business routes and vice versa.
  await app.register(adminRoutes, { prefix: '/v1/admin' });

  // Authenticated routes: auth -> idempotency run in registration order for every route below.
  await app.register(async (scope) => {
    scope.addHook('preHandler', authenticate);
    scope.addHook('preHandler', assertWritable); // view-only once the subscription and its grace period have ended
    scope.addHook('preHandler', idempotencyStart);
    scope.addHook('onSend', idempotencyFinish);
    // Everything a super admin changes while acting as a client's admin is kept in the platform audit log.
    // A successful change drops the cached reads it could affect (see lib/cache.ts). It runs before the reply is sent, so the
    // person who made the change (and anyone after them) never reads the old value. Reads never come here.
    scope.addHook('onSend', async (req, reply, payload) => {
      if (req.auth && reply.statusCode < 400 && req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
        const groups = cacheGroupsFor(req.method, req.url.split('?')[0]!);
        if (groups.length) await invalidate(req.auth.tenantId, ...groups);
      }
      return payload;
    });
    scope.addHook('onResponse', async (req, reply) => {
      if (!req.auth?.imp || req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return;
      await db.insertInto('platformAudit').values({ id: uuidv7(), adminId: req.auth.imp, clientId: req.auth.tenantId, action: 'impersonation.write',
        detail: JSON.stringify({ method: req.method, route: req.routeOptions.url ?? req.url, status: reply.statusCode }) }).execute().catch((e) => req.log.error(e, 'impersonation audit failed'));
    });
    await scope.register(userRoutes);
    await scope.register(outletRoutes);
    await scope.register(setupRoutes);
    await scope.register(catalogRoutes);
    await scope.register(translateRoutes);
    await scope.register(documentRoutes);
    await scope.register(historyRoutes);
    await scope.register(stockRoutes);
    await scope.register(customerRoutes);
    await scope.register(vendorRoutes);
    await scope.register(purchasingRoutes);
    await scope.register(garageRoutes);
    await scope.register(orderRoutes);
    await scope.register(kotRoutes);
    await scope.register(billingRoutes);
    await scope.register(reportRoutes);
    await scope.register(reportEngine);
    await scope.register(overviewRoutes);
  }, { prefix: '/v1' });

  return app;
}
