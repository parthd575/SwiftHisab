import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { uuidv7 } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { nextCounter } from '../../lib/counters.ts';
import { withTenant } from '../../lib/db.ts';
import { conflict, notFound, unprocessable } from '../../lib/errors.ts';
import { clean, OutletIdParams, OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';
import { orderDetail, recordEvent } from '../orders/service.ts';

/** The workshop's flow. Moving forward one step at a time is the norm; going back is allowed (a customer changes their mind), skipping ahead is not. */
export const JOB_FLOW = ['received', 'inspecting', 'estimate', 'approved', 'in_progress', 'ready'] as const;
const OPEN = [...JOB_FLOW];
const normalReg = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const Phone = Type.String({ pattern: '^[0-9+]{8,15}$' });

export const garageRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const read = [outletAccess, requireRole('captain')], cashier = [outletAccess, requireRole('cashier')];
  const base = '/outlets/:outletId';
  const tag = ['garage'];

  // ------------------------------------------------------------ vehicles
  app.get(`${base}/vehicles`, { preHandler: read, schema: { tags: tag, params: OutletParams, querystring: Type.Object({ q: Type.Optional(Type.String({ maxLength: 40 })) }) } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      let q = trx.selectFrom('vehicles as v').leftJoin('customers as c', 'c.id', 'v.customerId')
        .select(['v.id', 'v.regNo', 'v.make', 'v.model', 'v.year', 'v.customerId', 'c.name as ownerName', 'c.phone as ownerPhone'])
        .select((eb) => eb.selectFrom('jobCards as j').select(sql<Date | null>`max(j.created_at)`.as('d')).whereRef('j.vehicleId', '=', 'v.id').as('lastJobAt'))
        .where('v.archivedAt', 'is', null).orderBy('v.regNo').limit(300);
      if (req.query.q) { const like = `%${normalReg(req.query.q)}%`; q = q.where((eb) => eb.or([eb('v.regNo', 'like', like), eb('c.name', 'ilike', `%${req.query.q}%`), eb('c.phone', 'like', `%${req.query.q}%`)])); }
      return q.execute();
    }));

  app.post(`${base}/vehicles`, {
    preHandler: cashier,
    schema: { tags: tag, params: OutletParams, body: Type.Object({
      regNo: Type.String({ minLength: 4, maxLength: 20 }), make: Type.Optional(Type.String({ maxLength: 60 })), model: Type.Optional(Type.String({ maxLength: 60 })),
      year: Type.Optional(Type.Integer({ minimum: 1950, maximum: 2100 })), customerId: Type.Optional(Uuid),
      // Or create the owner on the spot: a walk-in rarely has an account yet.
      owner: Type.Optional(Type.Object({ name: Type.String({ minLength: 1, maxLength: 100 }), phone: Type.Optional(Phone) })),
    }) },
  }, async (req, reply) => {
    const b = req.body, regNo = normalReg(b.regNo);
    if (regNo.length < 4) throw unprocessable('invalid_registration', 'Enter the registration number');
    const row = await withTenant(req.auth.tenantId, async (trx) => {
      let customerId = b.customerId ?? null;
      if (!customerId && b.owner) {
        customerId = uuidv7();
        await trx.insertInto('customers').values({ id: customerId, tenantId: req.auth.tenantId, name: b.owner.name.trim(), phone: b.owner.phone ?? null, gstin: null, address: null, notes: null }).execute();
      }
      return trx.insertInto('vehicles').values({ id: uuidv7(), tenantId: req.auth.tenantId, customerId, regNo, make: b.make ?? null, model: b.model ?? null, year: b.year ?? null, notes: null }).returningAll().executeTakeFirstOrThrow();
    });
    return reply.code(201).send(row);
  });

  app.get(`${base}/vehicles/:vehicleId`, { preHandler: read, schema: { tags: tag, params: OutletIdParams('vehicleId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const v = await trx.selectFrom('vehicles as v').leftJoin('customers as c', 'c.id', 'v.customerId').select(['v.id', 'v.regNo', 'v.make', 'v.model', 'v.year', 'v.notes', 'v.customerId', 'c.name as ownerName', 'c.phone as ownerPhone'])
        .where('v.id', '=', req.params.vehicleId).executeTakeFirst();
      if (!v) throw notFound('Vehicle');
      // Service history: every job, with what it came to (invoice total, once billed).
      const jobs = await trx.selectFrom('jobCards as j').leftJoin('invoices as i', (jn) => jn.onRef('i.orderId', '=', 'j.orderId').on('i.documentType', '!=', 'credit_note'))
        .select(['j.id', 'j.jobNo', 'j.status', 'j.odometerKm', 'j.complaint', 'j.createdAt', 'i.totalPaise']).where('j.vehicleId', '=', v.id).orderBy('j.createdAt', 'desc').limit(50).execute();
      return { ...v, jobs };
    }));

  app.patch(`${base}/vehicles/:vehicleId`, {
    preHandler: cashier,
    schema: { tags: tag, params: OutletIdParams('vehicleId'), body: Type.Object({
      make: Type.Optional(Type.String({ maxLength: 60 })), model: Type.Optional(Type.String({ maxLength: 60 })), year: Type.Optional(Type.Integer({ minimum: 1950, maximum: 2100 })),
      notes: Type.Optional(Type.String({ maxLength: 500 })), customerId: Type.Optional(Uuid),
    }) },
  }, async (req) => {
    const row = await withTenant(req.auth.tenantId, (trx) => trx.updateTable('vehicles').set(clean(req.body)).where('id', '=', req.params.vehicleId).returningAll().executeTakeFirst());
    if (!row) throw notFound('Vehicle');
    return row;
  });

  // ------------------------------------------------------------ job cards
  const jobRows = (trx: Parameters<Parameters<typeof withTenant>[1]>[0], outletId: string) =>
    trx.selectFrom('jobCards as j').innerJoin('vehicles as v', 'v.id', 'j.vehicleId').leftJoin('customers as c', 'c.id', 'v.customerId').innerJoin('orders as o', 'o.id', 'j.orderId')
      .select(['j.id', 'j.jobNo', 'j.status', 'j.orderId', 'j.odometerKm', 'j.complaint', 'j.promisedAt', 'j.mechanicId', 'j.approvedAt', 'j.createdAt', 'v.id as vehicleId', 'v.regNo', 'v.make', 'v.model',
        'c.id as customerId', 'c.name as ownerName', 'c.phone as ownerPhone', 'o.status as orderStatus'])
      .select((eb) => eb.selectFrom('orderItems as i').select(sql<number>`coalesce(sum(i.qty * (i.unit_price_paise + i.modifier_total_paise)), 0)::int`.as('s')).whereRef('i.orderId', '=', 'j.orderId').where('i.status', '!=', 'voided').as('subtotalPaise'))
      .where('j.outletId', '=', outletId);

  app.get(`${base}/jobs`, {
    preHandler: read,
    schema: { tags: tag, params: OutletParams, querystring: Type.Object({ status: Type.Optional(Type.String()), limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 200 })) }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    let q = jobRows(trx, req.outlet.id).orderBy('j.createdAt', 'desc').limit(req.query.limit ?? 100);
    // Default: the live board (everything still in the workshop). A paid-but-not-yet-"delivered" job cannot exist: settling delivers it.
    const wanted = req.query.status ? req.query.status.split(',') : OPEN;
    q = q.where('j.status', 'in', wanted as never);
    return q.execute();
  }));

  app.post(`${base}/jobs`, {
    preHandler: cashier,
    schema: { tags: tag, params: OutletParams, body: Type.Object({
      vehicleId: Uuid, odometerKm: Type.Optional(Type.Integer({ minimum: 0, maximum: 2_000_000 })), complaint: Type.Optional(Type.String({ maxLength: 500 })),
      promisedAt: Type.Optional(Type.String({ format: 'date-time' })), mechanicId: Type.Optional(Uuid),
    }) },
  }, async (req, reply) => {
    const b = req.body;
    const out = await withTenant(req.auth.tenantId, async (trx) => {
      const v = await trx.selectFrom('vehicles').select(['id', 'customerId']).where('id', '=', b.vehicleId).where('archivedAt', 'is', null).executeTakeFirst();
      if (!v) throw notFound('Vehicle');
      const busy = await trx.selectFrom('jobCards').select('jobNo').where('vehicleId', '=', v.id).where('status', 'in', OPEN as never).executeTakeFirst();
      if (busy) throw conflict('vehicle_in_workshop', `This vehicle already has an open job (#${busy.jobNo})`);
      const order = await trx.insertInto('orders').values({
        id: uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, tableId: null, channel: 'job', customerId: v.customerId, captainId: req.auth.userId,
        pax: null, note: null, externalRef: null, closedAt: null,
      }).returningAll().executeTakeFirstOrThrow();
      const jobNo = await nextCounter(trx, req.auth.tenantId, req.outlet.id, 'job');
      const job = await trx.insertInto('jobCards').values({
        id: uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, orderId: order.id, vehicleId: v.id, jobNo, odometerKm: b.odometerKm ?? null, complaint: b.complaint ?? null,
        promisedAt: b.promisedAt ? new Date(b.promisedAt) : null, mechanicId: b.mechanicId ?? null, createdBy: req.auth.userId,
      }).returningAll().executeTakeFirstOrThrow();
      await recordEvent(trx, order, 'job_opened', req.auth.userId, { jobNo, vehicleId: v.id });
      return job;
    });
    return reply.code(201).send(out);
  });

  app.get(`${base}/jobs/:jobId`, { preHandler: read, schema: { tags: tag, params: OutletIdParams('jobId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const job = await jobRows(trx, req.outlet.id).where('j.id', '=', req.params.jobId).executeTakeFirst();
      if (!job) throw notFound('Job');
      return { job, order: await orderDetail(trx, req.outlet, job.orderId) };
    }));

  app.patch(`${base}/jobs/:jobId`, {
    preHandler: read,
    schema: { tags: tag, params: OutletIdParams('jobId'), body: Type.Object({
      status: Type.Optional(Type.Union(JOB_FLOW.map((s) => Type.Literal(s)))),
      odometerKm: Type.Optional(Type.Integer({ minimum: 0, maximum: 2_000_000 })), complaint: Type.Optional(Type.String({ maxLength: 500 })),
      promisedAt: Type.Optional(Type.Union([Type.String({ format: 'date-time' }), Type.Null()])), mechanicId: Type.Optional(Type.Union([Uuid, Type.Null()])),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const job = await trx.selectFrom('jobCards').selectAll().where('id', '=', req.params.jobId).where('outletId', '=', req.outlet.id).forUpdate().executeTakeFirst();
    if (!job) throw notFound('Job');
    if (!OPEN.includes(job.status as never)) throw conflict('job_closed', `Job is ${job.status}`);
    const { status, promisedAt, ...rest } = req.body;
    const set: Record<string, unknown> = { ...clean(rest), updatedAt: new Date() };
    if (promisedAt !== undefined) set.promisedAt = promisedAt ? new Date(promisedAt) : null;
    if (status) {
      const from = JOB_FLOW.indexOf(job.status as never), to = JOB_FLOW.indexOf(status);
      if (to > from + 1) throw unprocessable('job_step_skipped', `Move the job to "${JOB_FLOW[from + 1]}" first`);
      set.status = status;
      // The customer's go-ahead is on the record: when, and who recorded it.
      if (status === 'approved') { set.approvedAt = new Date(); }
      const order = await trx.selectFrom('orders').selectAll().where('id', '=', job.orderId).executeTakeFirstOrThrow();
      await recordEvent(trx, order, 'job_status', req.auth.userId, { from: job.status, to: status });
      if (status === 'approved') await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'job.estimate_approved', entityType: 'job', entityId: job.id, data: { jobNo: job.jobNo } });
    }
    const row = await trx.updateTable('jobCards').set(set).where('id', '=', job.id).returningAll().executeTakeFirstOrThrow();
    return row;
  }));
};
