import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { verifyAuditChain } from '../../lib/audit.ts';
import { localDate, onDays } from '../../lib/counters.ts';
import { withTenant } from '../../lib/db.ts';
import { OutletParams } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';

const DateStr = Type.String({ format: 'date' });
const csvCell = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;

export const reportRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const manager = [outletAccess, requireRole('manager')];
  const tag = ['reports'];

  // End-of-day close: what the owner needs to trust the day's numbers.
  app.get('/outlets/:outletId/reports/daily-close', {
    preHandler: manager,
    schema: { tags: tag, params: OutletParams, querystring: Type.Object({ date: Type.Optional(DateStr) }) },
  }, async (req) => {
    const tz = req.outlet.timezone;
    const date = req.query.date ?? localDate(new Date(), tz);
    return withTenant(req.auth.tenantId, async (trx) => {
      const day = (col: string) => onDays(col, tz, date, date);
      const docs = await trx.selectFrom('invoices').select([
        'documentType', sql<number>`count(*)::int`.as('count'), sql<number>`coalesce(sum(gross_paise),0)::int`.as('grossPaise'),
        sql<number>`coalesce(sum(discount_paise),0)::int`.as('discountPaise'), sql<number>`coalesce(sum(service_charge_paise),0)::int`.as('serviceChargePaise'),
        sql<number>`coalesce(sum(taxable_paise),0)::int`.as('taxablePaise'), sql<number>`coalesce(sum(cgst_paise + sgst_paise),0)::int`.as('taxPaise'),
        sql<number>`coalesce(sum(round_off_paise),0)::int`.as('roundOffPaise'), sql<number>`coalesce(sum(total_paise),0)::int`.as('totalPaise'),
      ]).where('outletId', '=', req.outlet.id).where(day('issued_at')).groupBy('documentType').execute();

      const pay = await trx.selectFrom('payments').select([
        'method', 'kind', sql<number>`coalesce(sum(amount_paise),0)::int`.as('amountPaise'), sql<number>`count(*)::int`.as('count'),
      ]).where('outletId', '=', req.outlet.id).where('status', '=', 'captured').where(day('captured_at')).groupBy(['method', 'kind']).execute();

      const exceptions = await trx.selectFrom('auditLog').select(['action', sql<number>`count(*)::int`.as('count')])
        .where('outletId', '=', req.outlet.id).where(day('created_at'))
        .where('action', 'in', ['order.item_voided', 'order.cancelled', 'invoice.reprinted', 'invoice.credit_note_issued', 'payment.manually_confirmed', 'payment.amount_mismatch', 'payment.overpaid'])
        .groupBy('action').execute();
      const voidValue = await trx.selectFrom('auditLog').select(sql<number>`coalesce(sum((data->>'amountPaise')::int),0)::int`.as('v'))
        .where('outletId', '=', req.outlet.id).where(day('created_at')).where('action', '=', 'order.item_voided').executeTakeFirstOrThrow();
      const open = await trx.selectFrom('orders').select(sql<number>`count(*)::int`.as('n')).where('outletId', '=', req.outlet.id).where('status', 'in', ['open', 'billed'])
        .where(sql<boolean>`not (channel = 'counter' and status = 'open' and not exists (select 1 from order_items i where i.order_id = orders.id and i.status <> 'voided'))`).executeTakeFirstOrThrow();

      const sales = docs.filter((d) => d.documentType !== 'credit_note');
      const credits = docs.find((d) => d.documentType === 'credit_note');
      const sum = (k: 'totalPaise' | 'taxPaise' | 'discountPaise' | 'serviceChargePaise' | 'count') => sales.reduce((a, d) => a + d[k], 0);
      const byMethod: Record<string, { paidPaise: number; refundedPaise: number; netPaise: number }> = {};
      for (const p of pay) {
        const m = (byMethod[p.method] ??= { paidPaise: 0, refundedPaise: 0, netPaise: 0 });
        if (p.kind === 'payment') m.paidPaise += p.amountPaise; else m.refundedPaise += p.amountPaise;
        m.netPaise = m.paidPaise - m.refundedPaise;
      }
      const netSales = sum('totalPaise') - (credits?.totalPaise ?? 0);
      const collected = Object.values(byMethod).reduce((a, m) => a + m.netPaise, 0);
      return {
        outletId: req.outlet.id, date, timezone: tz,
        sales: { invoiceCount: sum('count'), totalPaise: sum('totalPaise'), taxPaise: sum('taxPaise'), discountPaise: sum('discountPaise'), serviceChargePaise: sum('serviceChargePaise') },
        creditNotes: { count: credits?.count ?? 0, totalPaise: credits?.totalPaise ?? 0 },
        netSalesPaise: netSales,
        collections: byMethod,
        cashExpectedInDrawerPaise: byMethod.cash?.netPaise ?? 0,
        // Billed-but-unpaid money plus anything collected that does not match sales is worth a look.
        variancePaise: collected - netSales,
        exceptions: { voidedAfterKotPaise: voidValue.v, counts: Object.fromEntries(exceptions.map((e) => [e.action, e.count])) },
        openOrders: open.n,
      };
    });
  });

  // GSTR-1 style export: B2B, B2C-small by rate, and credit notes. JSON or invoice-level CSV.
  app.get('/outlets/:outletId/reports/gstr1', {
    preHandler: manager,
    schema: { tags: tag, params: OutletParams, querystring: Type.Object({ from: DateStr, to: DateStr, format: Type.Optional(Type.Union([Type.Literal('json'), Type.Literal('csv')])) }) },
  }, async (req, reply) => {
    const tz = req.outlet.timezone;
    const invoices = await withTenant(req.auth.tenantId, (trx) => trx.selectFrom('invoices')
      .select(['id', 'number', 'issuedAt', 'documentType', 'customer', 'taxBreakup', 'totalPaise', 'originalInvoiceId'])   // not the bill's lines: a year of them is large
      .where('outletId', '=', req.outlet.id).where(onDays('issued_at', tz, req.query.from, req.query.to))
      .orderBy('issuedAt').execute());
    const numbers = new Map(invoices.map((i) => [i.id, i.number]));

    type Slab = { rateBps: number; taxablePaise: number; cgstPaise: number; sgstPaise: number };
    const rows = invoices.flatMap((inv) => {
      const slabs = (inv.taxBreakup?.slabs ?? []) as Slab[];
      const sign = inv.documentType === 'credit_note' ? -1 : 1;
      return slabs.map((s) => ({
        number: inv.number, date: localDate(inv.issuedAt, tz), type: inv.documentType, gstin: (inv.customer?.gstin as string | undefined) ?? '',
        rateBps: s.rateBps, taxablePaise: sign * s.taxablePaise, cgstPaise: sign * s.cgstPaise, sgstPaise: sign * s.sgstPaise,
        invoiceTotalPaise: sign * inv.totalPaise, originalNumber: inv.originalInvoiceId ? numbers.get(inv.originalInvoiceId) ?? '' : '',
      }));
    });

    if (req.query.format === 'csv') {
      const head = ['invoice_no', 'date', 'type', 'customer_gstin', 'rate_pct', 'taxable_value', 'cgst', 'sgst', 'invoice_value', 'original_invoice_no'];
      const body = rows.map((r) => [r.number, r.date, r.type, r.gstin, r.rateBps / 100, r.taxablePaise / 100, r.cgstPaise / 100, r.sgstPaise / 100, r.invoiceTotalPaise / 100, r.originalNumber].map(csvCell).join(','));
      return reply.type('text/csv; charset=utf-8').header('content-disposition', `attachment; filename="gstr1-${req.query.from}_${req.query.to}.csv"`).send([head.join(','), ...body].join('\n'));
    }

    const b2cs = new Map<number, { rateBps: number; taxablePaise: number; cgstPaise: number; sgstPaise: number }>();
    for (const r of rows.filter((x) => !x.gstin && x.type !== 'credit_note')) {
      const e = b2cs.get(r.rateBps) ?? { rateBps: r.rateBps, taxablePaise: 0, cgstPaise: 0, sgstPaise: 0 };
      e.taxablePaise += r.taxablePaise; e.cgstPaise += r.cgstPaise; e.sgstPaise += r.sgstPaise; b2cs.set(r.rateBps, e);
    }
    return {
      period: { from: req.query.from, to: req.query.to },
      b2b: rows.filter((r) => r.gstin && r.type !== 'credit_note'),
      b2cs: [...b2cs.values()].sort((a, b) => a.rateBps - b.rateBps),
      creditNotes: rows.filter((r) => r.type === 'credit_note'),
      totals: {
        invoices: invoices.filter((i) => i.documentType !== 'credit_note').length,
        creditNotes: invoices.filter((i) => i.documentType === 'credit_note').length,
        taxablePaise: rows.reduce((a, r) => a + r.taxablePaise, 0),
        taxPaise: rows.reduce((a, r) => a + r.cgstPaise + r.sgstPaise, 0),
      },
    };
  });

  // ------------------------------------------------------------ audit
  app.get('/outlets/:outletId/audit', {
    preHandler: manager,
    schema: { tags: ['audit'], params: OutletParams, querystring: Type.Object({
      action: Type.Optional(Type.String()), beforeSeq: Type.Optional(Type.Integer()), limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 200, default: 50 })),
    }) },
  }, async (req) => withTenant(req.auth.tenantId, async (trx) => {
    let q = trx.selectFrom('auditLog').selectAll().where('outletId', '=', req.outlet.id).orderBy('seq', 'desc').limit(req.query.limit ?? 50);
    if (req.query.action) q = q.where('action', '=', req.query.action);
    if (req.query.beforeSeq) q = q.where('seq', '<', req.query.beforeSeq);
    return q.execute();
  }));

  // Tamper check across the whole tenant chain.
  app.get('/audit/verify', { preHandler: requireRole('owner'), schema: { tags: ['audit'] } }, async (req) =>
    withTenant(req.auth.tenantId, (trx) => verifyAuditChain(trx, req.auth.tenantId)));
};
