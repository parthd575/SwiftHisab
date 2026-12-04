import { Type } from '@sinclair/typebox';
import { sql, type RawBuilder } from 'kysely';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { dayStart } from '../../lib/counters.ts';
import { withTenant, type Trx } from '../../lib/db.ts';
import { notFound } from '../../lib/errors.ts';
import { OutletIdParams, OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess, requireRole, type OutletRow } from '../../plugins/auth.ts';
import { paidPaise } from '../billing/service.ts';
import { balanceOf } from '../customers/routes.ts';
import { orderDetail } from '../orders/service.ts';

/**
 * History: every bill and job the business has ever done, filterable, with a read-only view of any one of them.
 * Reads only. Nothing here changes a bill; corrections stay on the billing routes.
 */
const Date10 = Type.String({ format: 'date' });
const Q = Type.String({ maxLength: 60 });
const normalReg = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const PAGE = 40;

/** Opaque keyset cursor: where the previous page ended. Stable while new bills arrive at the top. */
const enc = (at: Date, id: string) => Buffer.from(`${at.toISOString()}|${id}`).toString('base64url');
function dec(c?: string): { at: string; id: string } | null {
  if (!c) return null;
  const [at, id] = Buffer.from(c, 'base64url').toString().split('|');
  return at && id && !Number.isNaN(Date.parse(at)) && /^[0-9a-f-]{36}$/.test(id) ? { at, id } : null;
}
const where = (parts: RawBuilder<unknown>[]) => (parts.length ? sql`where ${sql.join(parts, sql` and `)}` : sql``);
const like = (s: string) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;

export const historyRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const cashier = [outletAccess, requireRole('cashier')];
  const base = '/outlets/:outletId/history';
  const tag = ['history'];

  // ---------------------------------------------------------------- invoices
  // One CTE gives every document its derived payment status, so filters and rows agree.
  const invoiceBase = (outletId: string) => sql`
    select i.id, i.order_id, i.number, i.document_type, i.issued_at, i.total_paise, i.original_invoice_id, i.replaces_invoice_id,
      o.channel, o.customer_id, c.name as customer_name, c.phone as customer_phone,
      jc.id as job_id, jc.job_no, jc.vehicle_id, v.reg_no, v.make, v.model,
      coalesce(p.paid, 0)::int as paid_paise, coalesce(p.methods, '{}') as methods,
      case when i.document_type = 'credit_note' then 'credit_note'
           when exists (select 1 from invoices cn where cn.original_invoice_id = i.id and cn.document_type = 'credit_note') then 'credited'
           when coalesce(p.paid, 0) >= i.total_paise then 'paid'
           when coalesce(p.paid, 0) > 0 then 'partial'
           else 'unpaid' end as status
    from invoices i
    join orders o on o.id = i.order_id
    left join customers c on c.id = o.customer_id
    left join job_cards jc on jc.order_id = i.order_id
    left join vehicles v on v.id = jc.vehicle_id
    left join lateral (
      select sum(case when kind = 'payment' then amount_paise else -amount_paise end) as paid,
             array_agg(distinct method) filter (where kind = 'payment') as methods
      from payments where order_id = i.order_id and status = 'captured') p on true
    where i.outlet_id = ${outletId}`;

  function invoiceFilters(outlet: OutletRow, f: Record<string, any>): RawBuilder<unknown>[] {
    const w: RawBuilder<unknown>[] = [];
    if (f.from) w.push(sql`issued_at >= ${dayStart(f.from, outlet.timezone)}`);
    if (f.to) w.push(sql`issued_at < ${dayStart(f.to, outlet.timezone, 1)}`);
    if (f.status) w.push(sql`status = ${f.status}`);
    else if (f.type !== 'all') w.push(sql`document_type <> 'credit_note'`);   // credit notes are a correction trail: shown on request
    if (f.method) w.push(sql`${f.method} = any(methods)`);
    if (f.customerId) w.push(sql`customer_id = ${f.customerId}`);
    if (f.vehicleId) w.push(sql`vehicle_id = ${f.vehicleId}`);
    if (f.minPaise !== undefined) w.push(sql`total_paise >= ${f.minPaise}`);
    if (f.maxPaise !== undefined) w.push(sql`total_paise <= ${f.maxPaise}`);
    if (f.q) {
      const s = like(f.q), reg = normalReg(f.q);
      w.push(sql`(number ilike ${s} or customer_name ilike ${s} or customer_phone like ${s}${reg ? sql` or reg_no like ${like(reg)}` : sql``})`);
    }
    return w;
  }

  app.get(`${base}/invoices`, {
    preHandler: cashier,
    schema: { tags: tag, params: OutletParams, querystring: Type.Object({
      from: Type.Optional(Date10), to: Type.Optional(Date10), q: Type.Optional(Q),
      status: Type.Optional(Type.Union(['paid', 'partial', 'unpaid', 'credited', 'credit_note'].map((s) => Type.Literal(s)))),
      type: Type.Optional(Type.Union([Type.Literal('invoices'), Type.Literal('all')])),
      method: Type.Optional(Type.Union(['cash', 'upi', 'card', 'other', 'credit'].map((m) => Type.Literal(m)))),
      customerId: Type.Optional(Uuid), vehicleId: Type.Optional(Uuid),
      minPaise: Type.Optional(Type.Integer({ minimum: 0 })), maxPaise: Type.Optional(Type.Integer({ minimum: 0 })),
      cursor: Type.Optional(Type.String({ maxLength: 120 })), limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const f = req.query, limit = f.limit ?? PAGE, cur = dec(f.cursor);
    const filters = invoiceFilters(req.outlet, f);
    const page = cur ? [...filters, sql`(issued_at, id) < (${cur.at}::timestamptz, ${cur.id}::uuid)`] : filters;
    const [rows, sum] = await Promise.all([
      sql<any>`with b as (${invoiceBase(req.outlet.id)}) select * from b ${where(page)} order by issued_at desc, id desc limit ${limit + 1}`.execute(trx),
      sql<{ bills: number; total: number }>`with b as (${invoiceBase(req.outlet.id)})
        select count(*)::int as bills, coalesce(sum(total_paise), 0)::bigint::float8 as total from b
        ${where([...filters, sql`document_type <> 'credit_note' and not exists (select 1 from invoices cn where cn.original_invoice_id = b.id and cn.document_type = 'credit_note')`])}`.execute(trx),
    ]);
    const more = rows.rows.length > limit, out = rows.rows.slice(0, limit);
    const last = out[out.length - 1];
    return { rows: out.map(shapeInvoice), nextCursor: more && last ? enc(new Date(last.issuedAt), last.id) : null, summary: { bills: sum.rows[0]!.bills, totalPaise: Math.round(sum.rows[0]!.total) } };
  }));

  app.get(`${base}/invoices/:invoiceId`, { preHandler: cashier, schema: { tags: tag, params: OutletIdParams('invoiceId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const invoice = await trx.selectFrom('invoices').selectAll().where('id', '=', req.params.invoiceId).where('outletId', '=', req.outlet.id).executeTakeFirst();
      if (!invoice) throw notFound('Invoice');
      const [order, paid, related, job] = await Promise.all([
        orderDetail(trx, req.outlet, invoice.orderId),
        paidPaise(trx, invoice.orderId),
        trx.selectFrom('invoices').select(['id', 'number', 'documentType', 'totalPaise', 'issuedAt', 'originalInvoiceId', 'replacesInvoiceId', 'reason'])
          .where('orderId', '=', invoice.orderId).where('id', '!=', invoice.id).orderBy('issuedAt').execute(),
        jobOf(trx, invoice.orderId),
      ]);
      const credited = related.some((r) => r.originalInvoiceId === invoice.id);
      const current = invoice.documentType !== 'credit_note' && !credited;
      return { invoice, order, related, job, paidPaise: paid, balancePaise: current ? invoice.totalPaise - paid : null, current };
    }));

  // ---------------------------------------------------------------- jobs (garage)
  const jobBase = (outletId: string) => sql`
    select j.id, j.job_no, j.status, j.order_id, j.odometer_km, j.complaint, j.promised_at, j.created_at, j.updated_at,
      v.id as vehicle_id, v.reg_no, v.make, v.model, c.id as customer_id, c.name as owner_name, c.phone as owner_phone,
      o.status as order_status, inv.id as invoice_id, inv.number as invoice_number, inv.total_paise,
      coalesce(p.paid, 0)::int as paid_paise,
      case when inv.id is null then 'not_billed' when coalesce(p.paid, 0) >= inv.total_paise then 'paid' when coalesce(p.paid, 0) > 0 then 'partial' else 'unpaid' end as bill_status
    from job_cards j
    join vehicles v on v.id = j.vehicle_id
    join orders o on o.id = j.order_id
    left join customers c on c.id = v.customer_id
    left join lateral (select i.id, i.number, i.total_paise from invoices i where i.order_id = j.order_id and i.document_type <> 'credit_note'
        and not exists (select 1 from invoices cn where cn.original_invoice_id = i.id and cn.document_type = 'credit_note') order by i.issued_at desc limit 1) inv on true
    left join lateral (select sum(case when kind = 'payment' then amount_paise else -amount_paise end) as paid from payments where order_id = j.order_id and status = 'captured') p on true
    where j.outlet_id = ${outletId}`;

  app.get(`${base}/jobs`, {
    preHandler: cashier,
    schema: { tags: tag, params: OutletParams, querystring: Type.Object({
      from: Type.Optional(Date10), to: Type.Optional(Date10), q: Type.Optional(Q),
      status: Type.Optional(Type.String({ maxLength: 120 })),   // comma list of job stages
      bill: Type.Optional(Type.Union(['not_billed', 'unpaid', 'partial', 'paid'].map((s) => Type.Literal(s)))),
      vehicleId: Type.Optional(Uuid), customerId: Type.Optional(Uuid),
      cursor: Type.Optional(Type.String({ maxLength: 120 })), limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    const f = req.query, limit = f.limit ?? PAGE, cur = dec(f.cursor);
    const w: RawBuilder<unknown>[] = [];
    if (f.from) w.push(sql`created_at >= ${dayStart(f.from, req.outlet.timezone)}`);
    if (f.to) w.push(sql`created_at < ${dayStart(f.to, req.outlet.timezone, 1)}`);
    if (f.status) w.push(sql`status = any(${f.status.split(',')})`);
    if (f.bill) w.push(sql`bill_status = ${f.bill}`);
    if (f.vehicleId) w.push(sql`vehicle_id = ${f.vehicleId}`);
    if (f.customerId) w.push(sql`customer_id = ${f.customerId}`);
    if (f.q) {
      const s = like(f.q), reg = normalReg(f.q), no = /^\d{1,9}$/.test(f.q.trim()) ? Number(f.q.trim()) : null;
      w.push(sql`(owner_name ilike ${s} or owner_phone like ${s} or make ilike ${s} or model ilike ${s}${reg ? sql` or reg_no like ${like(reg)}` : sql``}${no !== null ? sql` or job_no = ${no}` : sql``})`);
    }
    const page = cur ? [...w, sql`(created_at, id) < (${cur.at}::timestamptz, ${cur.id}::uuid)`] : w;
    const [rows, sum] = await Promise.all([
      sql<any>`with b as (${jobBase(req.outlet.id)}) select * from b ${where(page)} order by created_at desc, id desc limit ${limit + 1}`.execute(trx),
      sql<{ jobs: number; total: number }>`with b as (${jobBase(req.outlet.id)}) select count(*)::int as jobs, coalesce(sum(total_paise), 0)::bigint::float8 as total from b ${where(w)}`.execute(trx),
    ]);
    const more = rows.rows.length > limit, out = rows.rows.slice(0, limit), last = out[out.length - 1];
    return { rows: out.map(shapeJob), nextCursor: more && last ? enc(new Date(last.createdAt), last.id) : null, summary: { jobs: sum.rows[0]!.jobs, totalPaise: Math.round(sum.rows[0]!.total) } };
  }));

  app.get(`${base}/jobs/:jobId`, { preHandler: cashier, schema: { tags: tag, params: OutletIdParams('jobId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const r = await sql<any>`with b as (${jobBase(req.outlet.id)}) select * from b where id = ${req.params.jobId}`.execute(trx);
      if (!r.rows[0]) throw notFound('Job');
      const job = shapeJob(r.rows[0]);
      const [order, invoices, paid] = await Promise.all([
        orderDetail(trx, req.outlet, job.orderId),
        trx.selectFrom('invoices').select(['id', 'number', 'documentType', 'totalPaise', 'issuedAt', 'originalInvoiceId', 'replacesInvoiceId', 'reason']).where('orderId', '=', job.orderId).orderBy('issuedAt').execute(),
        paidPaise(trx, job.orderId),
      ]);
      return { job, order, invoices, paidPaise: paid, balancePaise: job.invoiceId ? (job.totalPaise ?? 0) - paid : null };
    }));

  // ---------------------------------------------------------------- vehicles and customers
  app.get(`${base}/vehicles/:vehicleId`, { preHandler: cashier, schema: { tags: tag, params: OutletIdParams('vehicleId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const v = await trx.selectFrom('vehicles as v').leftJoin('customers as c', 'c.id', 'v.customerId')
        .select(['v.id', 'v.regNo', 'v.make', 'v.model', 'v.year', 'v.notes', 'v.customerId', 'c.name as ownerName', 'c.phone as ownerPhone']).where('v.id', '=', req.params.vehicleId).executeTakeFirst();
      if (!v) throw notFound('Vehicle');
      const jobs = (await sql<any>`with b as (${jobBase(req.outlet.id)}) select * from b where vehicle_id = ${v.id} order by created_at desc limit 200`.execute(trx)).rows.map(shapeJob);
      const billed = jobs.filter((j) => j.invoiceId && j.status !== 'cancelled');
      const spent = billed.reduce((a, j) => a + (j.totalPaise ?? 0), 0);
      return {
        vehicle: v, jobs,
        stats: { visits: jobs.filter((j) => j.status !== 'cancelled').length, spentPaise: spent, averagePaise: billed.length ? Math.round(spent / billed.length) : 0,
          firstVisit: jobs[jobs.length - 1]?.createdAt ?? null, lastVisit: jobs[0]?.createdAt ?? null, lastOdometerKm: jobs.find((j) => j.odometerKm != null)?.odometerKm ?? null },
      };
    }));

  app.get(`${base}/customers/:customerId`, { preHandler: cashier, schema: { tags: tag, params: OutletIdParams('customerId') } }, async (req) =>
    withTenant(req.auth.tenantId, async (trx) => {
      const c = await trx.selectFrom('customers').select(['id', 'name', 'phone']).where('id', '=', req.params.customerId).executeTakeFirst();
      if (!c) throw notFound('Customer');
      const invoices = (await sql<any>`with b as (${invoiceBase(req.outlet.id)}) select * from b where customer_id = ${c.id} and document_type <> 'credit_note' order by issued_at desc, id desc limit 100`.execute(trx)).rows.map(shapeInvoice);
      const counted = invoices.filter((i) => i.status !== 'credited');
      const vehicles = await trx.selectFrom('vehicles').select(['id', 'regNo', 'make', 'model']).where('customerId', '=', c.id).where('archivedAt', 'is', null).orderBy('regNo').execute();
      const jobs = vehicles.length ? (await sql<any>`with b as (${jobBase(req.outlet.id)}) select * from b where customer_id = ${c.id} order by created_at desc limit 100`.execute(trx)).rows.map(shapeJob) : [];
      const spent = counted.reduce((a, i) => a + i.totalPaise, 0);
      return {
        customer: { ...c, balancePaise: await balanceOf(trx, c.id) }, invoices, vehicles, jobs,
        stats: { visits: counted.length, spentPaise: spent, averagePaise: counted.length ? Math.round(spent / counted.length) : 0, lastVisit: counted[0]?.issuedAt ?? null },
      };
    }));
};

async function jobOf(trx: Trx, orderId: string) {
  return (await trx.selectFrom('jobCards as j').innerJoin('vehicles as v', 'v.id', 'j.vehicleId')
    .select(['j.id', 'j.jobNo', 'j.status', 'j.odometerKm', 'j.complaint', 'v.id as vehicleId', 'v.regNo', 'v.make', 'v.model']).where('j.orderId', '=', orderId).executeTakeFirst()) ?? null;
}

const shapeInvoice = (r: any) => ({
  id: r.id as string, orderId: r.orderId as string, number: r.number as string, documentType: r.documentType as string, issuedAt: r.issuedAt as Date,
  totalPaise: r.totalPaise as number, paidPaise: r.paidPaise as number, status: r.status as 'paid' | 'partial' | 'unpaid' | 'credited' | 'credit_note',
  methods: (r.methods ?? []) as string[], channel: r.channel as string, customerId: (r.customerId ?? null) as string | null, customerName: (r.customerName ?? null) as string | null,
  customerPhone: (r.customerPhone ?? null) as string | null, jobId: (r.jobId ?? null) as string | null, jobNo: (r.jobNo ?? null) as number | null,
  vehicleId: (r.vehicleId ?? null) as string | null, regNo: (r.regNo ?? null) as string | null, make: (r.make ?? null) as string | null, model: (r.model ?? null) as string | null,
});

const shapeJob = (r: any) => ({
  id: r.id as string, jobNo: r.jobNo as number, status: r.status as string, orderId: r.orderId as string, orderStatus: r.orderStatus as string,
  odometerKm: (r.odometerKm ?? null) as number | null, complaint: (r.complaint ?? null) as string | null, promisedAt: (r.promisedAt ?? null) as Date | null,
  createdAt: r.createdAt as Date, updatedAt: r.updatedAt as Date,
  vehicleId: r.vehicleId as string, regNo: r.regNo as string, make: (r.make ?? null) as string | null, model: (r.model ?? null) as string | null,
  customerId: (r.customerId ?? null) as string | null, ownerName: (r.ownerName ?? null) as string | null, ownerPhone: (r.ownerPhone ?? null) as string | null,
  invoiceId: (r.invoiceId ?? null) as string | null, invoiceNumber: (r.invoiceNumber ?? null) as string | null, totalPaise: (r.totalPaise ?? null) as number | null,
  paidPaise: r.paidPaise as number, billStatus: r.billStatus as 'not_billed' | 'unpaid' | 'partial' | 'paid',
});
