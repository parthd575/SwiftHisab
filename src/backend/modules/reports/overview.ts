import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { withTenant } from '../../lib/db.ts';
import { AppError } from '../../lib/errors.ts';
import { OutletParams } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';

const DAY = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const span = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY) + 1;
const WATCHED = ['order.item_voided', 'order.cancelled', 'invoice.reprinted', 'invoice.credit_note_issued', 'payment.manually_confirmed', 'payment.amount_mismatch', 'payment.overpaid'];

/** Everything the dashboard draws, in one round trip so every tile and chart agrees on the same slice. */
export const overviewRoutes: FastifyPluginAsyncTypebox = async (app) => {
  app.get('/outlets/:outletId/reports/overview', {
    preHandler: [outletAccess, requireRole('manager')],
    schema: { tags: ['reports'], params: OutletParams, querystring: Type.Object({ from: Type.String({ format: 'date' }), to: Type.String({ format: 'date' }) }) },
  }, async (req) => {
    const { from, to } = req.query;
    const days = span(from, to);
    if (days < 1 || days > 366) throw new AppError(400, 'invalid_range', 'Range must be 1-366 days');
    const prevFrom = addDays(from, -days), prevTo = addDays(from, -1);
    const tz = req.outlet.timezone, id = req.outlet.id;
    // Net sales = invoices minus credit notes, so a cancelled bill never inflates the day.
    const signed = (col: string) => sql.raw(`case when document_type = 'credit_note' then -${col} else ${col} end`);
    const day = sql`(issued_at at time zone ${tz})::date`;

    return withTenant(req.auth.tenantId, async (trx) => {
      const daily = await sql<{ d: string; net: number; bills: number; discount: number; tax: number }>`
        select ${day}::text as d, coalesce(sum(${signed('total_paise')}), 0)::int as net,
          (count(*) filter (where document_type <> 'credit_note') - count(*) filter (where document_type = 'credit_note'))::int as bills,
          coalesce(sum(${signed('discount_paise')}), 0)::int as discount, coalesce(sum(${signed('cgst_paise + sgst_paise')}), 0)::int as tax
        from invoices where outlet_id = ${id} and ${day} between ${prevFrom}::date and ${to}::date group by 1`.execute(trx);
      const hourly = await sql<{ h: number; net: number; bills: number }>`
        select extract(hour from issued_at at time zone ${tz})::int as h, coalesce(sum(${signed('total_paise')}), 0)::int as net,
          (count(*) filter (where document_type <> 'credit_note') - count(*) filter (where document_type = 'credit_note'))::int as bills
        from invoices where outlet_id = ${id} and ${day} between ${from}::date and ${to}::date group by 1`.execute(trx);
      const top = await sql<{ name: string; qty: number; revenue: number }>`
        select l->>'name' as name, round(sum((l->>'qty')::numeric), 3)::float8 as qty, sum((l->>'taxablePaise')::int)::int as revenue
        from invoices i cross join lateral jsonb_array_elements(i.lines) l
        where i.outlet_id = ${id} and i.document_type <> 'credit_note' and (i.issued_at at time zone ${tz})::date between ${from}::date and ${to}::date
          and not exists (select 1 from invoices c where c.original_invoice_id = i.id)
        group by 1 order by revenue desc limit 8`.execute(trx);
      const pay = await sql<{ method: string; net: number }>`
        select method, coalesce(sum(case when kind = 'refund' then -amount_paise else amount_paise end), 0)::int as net
        from payments where outlet_id = ${id} and status = 'captured' and (captured_at at time zone ${tz})::date between ${from}::date and ${to}::date
        group by method order by net desc`.execute(trx);
      const chan = await sql<{ channel: string; net: number; bills: number }>`
        select o.channel, coalesce(sum(${sql.raw("case when i.document_type = 'credit_note' then -i.total_paise else i.total_paise end")}), 0)::int as net,
          (count(*) filter (where i.document_type <> 'credit_note') - count(*) filter (where i.document_type = 'credit_note'))::int as bills
        from invoices i join orders o on o.id = i.order_id
        where i.outlet_id = ${id} and (i.issued_at at time zone ${tz})::date between ${from}::date and ${to}::date group by o.channel order by net desc`.execute(trx);
      const ex = await sql<{ action: string; n: number; amount: number }>`
        select action, count(*)::int as n, coalesce(sum((data->>'amountPaise')::int) filter (where action = 'order.item_voided'), 0)::int as amount
        from audit_log where outlet_id = ${id} and (created_at at time zone ${tz})::date between ${from}::date and ${to}::date and action = any(${WATCHED}) group by action`.execute(trx);
      const open = await sql<{ n: number }>`select count(*)::int as n from orders o where o.outlet_id = ${id} and o.status in ('open', 'billed') and not (o.channel = 'counter' and o.status = 'open' and not exists (select 1 from order_items i where i.order_id = o.id and i.status <> 'voided'))`.execute(trx);

      const byDate = new Map(daily.rows.map((r) => [r.d, r]));
      const at = (d: string) => byDate.get(d) ?? { d, net: 0, bills: 0, discount: 0, tax: 0 };
      const series = (start: string) => Array.from({ length: days }, (_, i) => at(addDays(start, i)));
      const cur = series(from), prev = series(prevFrom);
      const total = (rows: typeof cur) => {
        const net = rows.reduce((a, r) => a + r.net, 0), bills = rows.reduce((a, r) => a + r.bills, 0);
        return { netSalesPaise: net, bills, avgBillPaise: bills > 0 ? Math.round(net / bills) : 0, discountPaise: rows.reduce((a, r) => a + r.discount, 0), taxPaise: rows.reduce((a, r) => a + r.tax, 0) };
      };
      const hours = new Map(hourly.rows.map((r) => [r.h, r]));
      return {
        range: { from, to, days }, previous: { from: prevFrom, to: prevTo },
        kpis: total(cur), previousKpis: total(prev),
        daily: cur.map((r) => ({ date: r.d, netPaise: r.net, bills: r.bills })),
        previousDaily: prev.map((r) => ({ date: r.d, netPaise: r.net, bills: r.bills })),
        hourly: Array.from({ length: 24 }, (_, h) => ({ hour: h, netPaise: hours.get(h)?.net ?? 0, bills: hours.get(h)?.bills ?? 0 })),
        topItems: top.rows.map((r) => ({ name: r.name, qty: r.qty, revenuePaise: r.revenue })),
        payments: pay.rows.map((r) => ({ method: r.method, netPaise: r.net })).filter((r) => r.netPaise !== 0),
        channels: chan.rows.map((r) => ({ channel: r.channel, netPaise: r.net, bills: r.bills })),
        exceptions: { counts: Object.fromEntries(ex.rows.map((r) => [r.action, r.n])), voidedAfterKotPaise: ex.rows.find((r) => r.action === 'order.item_voided')?.amount ?? 0 },
        openOrders: open.rows[0]?.n ?? 0,
      };
    });
  });
};
