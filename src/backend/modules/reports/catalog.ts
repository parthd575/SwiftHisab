import { sql, type RawBuilder } from 'kysely';
import type { BusinessType } from '@pos/shared';
import { onDays } from '../../lib/counters.ts';
import type { Trx } from '../../lib/db.ts';

/**
 * Every report is a definition: who gets it, which columns it has, and one query. The engine does the rest
 * (date range, totals, CSV, permissions), so adding a report never touches routes or screens.
 */
export type ColKind = 'text' | 'int' | 'qty' | 'money' | 'pct' | 'date';
export interface Col { key: string; kind: ColKind; total?: boolean }
export type Group = 'sales' | 'tax' | 'staff' | 'stock' | 'service' | 'purchases' | 'control';
export interface Ctx { outletId: string; tz: string; from: string; to: string; days: number }
export interface Def {
  key: string; group: Group; types: BusinessType[]; columns: Col[];
  /** As-of reports describe "now" (stock, dues), so the date range does not apply. */
  asOf?: boolean;
  /** A threshold the user can change (e.g. "no sale in N days"). */
  param?: { key: 'days'; default: number; max: number };
  run: (trx: Trx, c: Ctx) => Promise<Record<string, unknown>[]>;
}

const ALL: BusinessType[] = ['restaurant', 'kirana', 'garage'];
const SHOP: BusinessType[] = ['kirana', 'garage'];
const rows = async (trx: Trx, q: RawBuilder<Record<string, unknown>>) => (await q.execute(trx)).rows as Record<string, unknown>[];

// Dates in the outlet's own time zone, as the dashboard does.
const dateOf = (col: string, c: Ctx) => sql`(${sql.ref(col)} at time zone ${c.tz})::date`;
const between = (col: string, c: Ctx) => onDays(col, c.tz, c.from, c.to);
const signed = (col: string) => sql.raw(`case when i.document_type = 'credit_note' then -i.${col} else i.${col} end`);
const signedTax = sql`(${signed('cgst_paise')} + ${signed('sgst_paise')})`;

/** Sold lines: one row per invoice line (cancelled bills excluded), joined to the item for category, kind and buying price. */
const lines = (c: Ctx) => sql`
  select o.captain_id, o.customer_id, l->>'name' as name, l->>'hsnSac' as hsn, (l->>'gstRateBps')::int as rate,
    (l->>'qty')::numeric as qty, coalesce(l->>'unit', 'pc') as unit, (l->>'taxablePaise')::int as taxable,
    round((l->>'taxablePaise')::int * (l->>'gstRateBps')::int / 10000.0)::int as tax,
    oi.menu_item_id as item_id, coalesce(oi.kind, 'dish') as kind, coalesce(cat.name, '-') as category, mi.purchase_price_paise as cost
  from invoices i join orders o on o.id = i.order_id
    cross join lateral jsonb_array_elements(i.lines) l
    left join order_items oi on oi.id = (l->>'id')::uuid
    left join menu_items mi on mi.id = oi.menu_item_id
    left join categories cat on cat.id = mi.category_id
  where i.outlet_id = ${c.outletId} and i.document_type <> 'credit_note'
    and not exists (select 1 from invoices cn where cn.original_invoice_id = i.id and cn.document_type = 'credit_note')
    and ${between('i.issued_at', c)}`;

const itemSales = (kind?: string): Def['run'] => (trx, c) => rows(trx, sql`
  with sl as (${lines(c)})
  select name, max(hsn) as hsn, unit, round(sum(qty), 3)::float8 as qty, sum(taxable)::int as taxable, sum(tax)::int as tax, (sum(taxable) + sum(tax))::int as total
  from sl ${kind ? sql`where kind = ${kind}` : sql``} group by name, unit order by sum(taxable) desc`);

const bySigned = (group: string, join: string): Def['run'] => (trx, c) => rows(trx, sql`
  select ${sql.raw(group)} as name,
    (count(*) filter (where i.document_type <> 'credit_note') - count(*) filter (where i.document_type = 'credit_note'))::int as bills,
    coalesce(sum(${signed('total_paise')}), 0)::int as net
  from invoices i join orders o on o.id = i.order_id ${sql.raw(join)}
  where i.outlet_id = ${c.outletId} and ${between('i.issued_at', c)} group by 1 order by net desc`)
  .then((r) => r.map((x) => ({ ...x, avg: Number(x.bills) > 0 ? Math.round(Number(x.net) / Number(x.bills)) : 0 })));

const money = (key: string, total = true): Col => ({ key, kind: 'money', total });

export const REPORTS: Def[] = [
  // ------------------------------------------------------------ sales
  { key: 'sales-summary', group: 'sales', types: ALL, columns: [{ key: 'date', kind: 'date' }, { key: 'bills', kind: 'int', total: true }, money('gross'), money('discount'), money('taxable'), money('tax'), money('total')],
    run: (trx, c) => rows(trx, sql`
      select ${dateOf('issued_at', c)}::text as date,
        (count(*) filter (where document_type <> 'credit_note') - count(*) filter (where document_type = 'credit_note'))::int as bills,
        coalesce(sum(${signed('gross_paise')}), 0)::int as gross, coalesce(sum(${signed('discount_paise')}), 0)::int as discount,
        coalesce(sum(${signed('taxable_paise')}), 0)::int as taxable, coalesce(sum(${signedTax}), 0)::int as tax, coalesce(sum(${signed('total_paise')}), 0)::int as total
      from invoices i where i.outlet_id = ${c.outletId} and ${between('i.issued_at', c)} group by 1 order by 1`) },
  { key: 'item-sales', group: 'sales', types: ['restaurant', 'kirana'], columns: [{ key: 'name', kind: 'text' }, { key: 'hsn', kind: 'text' }, { key: 'qty', kind: 'qty' }, { key: 'unit', kind: 'text' }, money('taxable'), money('tax'), money('total')], run: itemSales() },
  { key: 'category-sales', group: 'sales', types: ['restaurant', 'kirana'], columns: [{ key: 'category', kind: 'text' }, { key: 'items', kind: 'int', total: true }, money('taxable'), money('tax'), money('total')],
    run: (trx, c) => rows(trx, sql`
      with sl as (${lines(c)})
      select category, count(distinct name)::int as items, sum(taxable)::int as taxable, sum(tax)::int as tax, (sum(taxable) + sum(tax))::int as total
      from sl group by category order by sum(taxable) desc`) },
  { key: 'payments', group: 'sales', types: ALL, columns: [{ key: 'method', kind: 'text' }, { key: 'count', kind: 'int', total: true }, money('collected'), money('refunded'), money('net')],
    run: (trx, c) => rows(trx, sql`
      select method, count(*) filter (where kind = 'payment')::int as count,
        coalesce(sum(amount_paise) filter (where kind = 'payment'), 0)::int as collected, coalesce(sum(amount_paise) filter (where kind = 'refund'), 0)::int as refunded,
        coalesce(sum(case when kind = 'refund' then -amount_paise else amount_paise end), 0)::int as net
      from payments where outlet_id = ${c.outletId} and status = 'captured' and ${between('captured_at', c)} group by method order by net desc`) },
  { key: 'staff-sales', group: 'staff', types: ALL, columns: [{ key: 'name', kind: 'text' }, { key: 'bills', kind: 'int', total: true }, money('net'), money('avg', false)],
    run: (trx, c) => bySigned("coalesce(u.name, '-')", 'left join users u on u.id = o.captain_id')(trx, c) },
  { key: 'customer-sales', group: 'staff', types: SHOP, columns: [{ key: 'name', kind: 'text' }, { key: 'bills', kind: 'int', total: true }, money('net'), money('avg', false)],
    run: (trx, c) => bySigned("coalesce(cu.name, 'Walk-in')", 'left join customers cu on cu.id = o.customer_id')(trx, c) },

  // ------------------------------------------------------------ restaurant
  { key: 'channel-sales', group: 'sales', types: ['restaurant'], columns: [{ key: 'name', kind: 'text' }, { key: 'bills', kind: 'int', total: true }, money('net'), money('avg', false)],
    run: (trx, c) => bySigned('o.channel', '')(trx, c) },
  { key: 'table-performance', group: 'sales', types: ['restaurant'], columns: [{ key: 'name', kind: 'text' }, { key: 'orders', kind: 'int', total: true }, { key: 'covers', kind: 'int', total: true }, money('net'), money('perCover', false), { key: 'avgMinutes', kind: 'int' }],
    run: (trx, c) => rows(trx, sql`
      select t.name, count(*) filter (where i.document_type <> 'credit_note')::int as orders, coalesce(sum(o.pax) filter (where i.document_type <> 'credit_note'), 0)::int as covers,
        coalesce(sum(${signed('total_paise')}), 0)::int as net,
        round(avg(extract(epoch from (o.closed_at - o.opened_at)) / 60) filter (where o.closed_at is not null))::int as "avgMinutes"
      from invoices i join orders o on o.id = i.order_id join dining_tables t on t.id = o.table_id
      where i.outlet_id = ${c.outletId} and ${between('i.issued_at', c)} group by t.name order by net desc`)
      .then((r) => r.map((x) => ({ ...x, perCover: Number(x.covers) > 0 ? Math.round(Number(x.net) / Number(x.covers)) : 0 }))) },
  { key: 'kot-speed', group: 'service', types: ['restaurant'], columns: [{ key: 'station', kind: 'text' }, { key: 'tickets', kind: 'int', total: true }, { key: 'avgMinutes', kind: 'int' }, { key: 'slowest', kind: 'int' }],
    run: (trx, c) => rows(trx, sql`
      select coalesce(s.name, '-') as station, count(*)::int as tickets,
        round(avg(extract(epoch from (k.updated_at - k.created_at)) / 60))::int as "avgMinutes", round(max(extract(epoch from (k.updated_at - k.created_at)) / 60))::int as slowest
      from kots k left join stations s on s.id = k.station_id
      where k.outlet_id = ${c.outletId} and k.status in ('ready', 'served') and ${between('k.created_at', c)} group by 1 order by tickets desc`) },
  { key: 'voids', group: 'control', types: ['restaurant'], columns: [{ key: 'date', kind: 'date' }, { key: 'name', kind: 'text' }, { key: 'qty', kind: 'qty' }, money('amount'), { key: 'reason', kind: 'text' }, { key: 'by', kind: 'text' }],
    run: (trx, c) => rows(trx, sql`
      select ${dateOf('a.created_at', c)}::text as date, a.data->>'name' as name, (a.data->>'qty')::float8 as qty, coalesce((a.data->>'amountPaise')::int, 0) as amount, a.data->>'reason' as reason, coalesce(u.name, '-') as by
      from audit_log a left join users u on u.id = a.actor_id
      where a.outlet_id = ${c.outletId} and a.action = 'order.item_voided' and ${between('a.created_at', c)} order by a.created_at desc limit 500`) },

  // ------------------------------------------------------------ tax and control (all types)
  { key: 'tax-summary', group: 'tax', types: ALL, columns: [{ key: 'hsn', kind: 'text' }, { key: 'rate', kind: 'pct' }, money('taxable'), money('cgst'), money('sgst'), money('tax')],
    run: (trx, c) => rows(trx, sql`
      with sl as (${lines(c)})
      select hsn, rate / 100.0 as rate, sum(taxable)::int as taxable, round(sum(taxable) * rate / 20000.0)::int as cgst, round(sum(taxable) * rate / 20000.0)::int as sgst, (2 * round(sum(taxable) * rate / 20000.0))::int as tax
      from sl group by hsn, rate order by hsn, rate`) },
  { key: 'discounts', group: 'control', types: ALL, columns: [{ key: 'date', kind: 'date' }, { key: 'number', kind: 'text' }, money('gross'), money('discount'), { key: 'discountPct', kind: 'pct' }, money('total')],
    run: (trx, c) => rows(trx, sql`
      select ${dateOf('i.issued_at', c)}::text as date, i.number, i.gross_paise as gross, i.discount_paise as discount,
        round(i.discount_paise * 100.0 / nullif(i.gross_paise, 0), 1)::float8 as "discountPct", i.total_paise as total
      from invoices i where i.outlet_id = ${c.outletId} and i.document_type <> 'credit_note' and i.discount_paise > 0 and ${between('i.issued_at', c)} order by i.issued_at desc`) },
  { key: 'cancellations', group: 'control', types: ALL, columns: [{ key: 'date', kind: 'date' }, { key: 'number', kind: 'text' }, { key: 'original', kind: 'text' }, money('total'), { key: 'reason', kind: 'text' }],
    run: (trx, c) => rows(trx, sql`
      select ${dateOf('i.issued_at', c)}::text as date, i.number, o.number as original, i.total_paise as total, i.reason
      from invoices i join invoices o on o.id = i.original_invoice_id
      where i.outlet_id = ${c.outletId} and i.document_type = 'credit_note' and ${between('i.issued_at', c)} order by i.issued_at desc`) },
  { key: 'invoice-register', group: 'tax', types: ALL, columns: [{ key: 'date', kind: 'date' }, { key: 'number', kind: 'text' }, { key: 'type', kind: 'text' }, { key: 'customer', kind: 'text' }, { key: 'gstin', kind: 'text' }, money('taxable'), money('tax'), money('total')],
    run: (trx, c) => rows(trx, sql`
      select ${dateOf('i.issued_at', c)}::text as date, i.number, i.document_type as type, coalesce(nullif(i.customer->>'name', ''), '-') as customer, coalesce(i.customer->>'gstin', '') as gstin,
        ${signed('taxable_paise')} as taxable, ${signedTax} as tax, ${signed('total_paise')} as total
      from invoices i where i.outlet_id = ${c.outletId} and ${between('i.issued_at', c)} order by i.issued_at`) },

  // ------------------------------------------------------------ kirana
  { key: 'item-profit', group: 'sales', types: ['kirana'], columns: [{ key: 'name', kind: 'text' }, { key: 'qty', kind: 'qty' }, { key: 'unit', kind: 'text' }, money('revenue'), money('cost'), money('profit'), { key: 'margin', kind: 'pct' }],
    run: (trx, c) => rows(trx, sql`
      with sl as (${lines(c)})
      select name, unit, round(sum(qty), 3)::float8 as qty, sum(taxable)::int as revenue,
        case when bool_and(cost is not null) then round(sum(qty * cost))::int end as cost,
        case when bool_and(cost is not null) then (sum(taxable) - round(sum(qty * cost)))::int end as profit,
        case when bool_and(cost is not null) and sum(taxable) > 0 then round((sum(taxable) - sum(qty * cost)) * 100.0 / sum(taxable), 1)::float8 end as margin
      from sl group by name, unit order by sum(taxable) desc`) },
  { key: 'stock-summary', group: 'stock', asOf: true, types: SHOP, columns: [{ key: 'name', kind: 'text' }, { key: 'qty', kind: 'qty' }, { key: 'unit', kind: 'text' }, money('costValue'), money('saleValue')],
    run: (trx, c) => rows(trx, sql`
      select name, stock_qty::float8 as qty, unit, case when purchase_price_paise is not null then round(greatest(stock_qty, 0) * purchase_price_paise)::int end as "costValue",
        round(greatest(stock_qty, 0) * base_price_paise)::int as "saleValue"
      from menu_items where outlet_id = ${c.outletId} and archived_at is null and track_stock order by name`) },
  { key: 'reorder-list', group: 'stock', asOf: true, types: SHOP, columns: [{ key: 'name', kind: 'text' }, { key: 'qty', kind: 'qty' }, { key: 'unit', kind: 'text' }, { key: 'reorderLevel', kind: 'qty' }, { key: 'vendor', kind: 'text' }, money('lastCost', false)],
    run: (trx, c) => rows(trx, sql`
      select m.name, m.stock_qty::float8 as qty, m.unit, m.reorder_level::float8 as "reorderLevel", coalesce(lp.vendor, '-') as vendor, lp.cost as "lastCost"
      from menu_items m left join lateral (
        select v.name as vendor, s.unit_cost_paise as cost from stock_movements s left join vendors v on v.id = s.vendor_id
        where s.item_id = m.id and s.kind = 'purchase' order by s.created_at desc limit 1) lp on true
      where m.outlet_id = ${c.outletId} and m.archived_at is null and m.track_stock and m.stock_qty <= coalesce(m.reorder_level, 0) order by m.stock_qty`) },
  { key: 'slow-movers', group: 'stock', asOf: true, param: { key: 'days', default: 30, max: 365 }, types: ['kirana'], columns: [{ key: 'name', kind: 'text' }, { key: 'qty', kind: 'qty' }, { key: 'unit', kind: 'text' }, { key: 'lastSold', kind: 'date' }, { key: 'daysSince', kind: 'int' }, money('costValue')],
    run: (trx, c) => rows(trx, sql`
      select * from (
        select m.name, m.stock_qty::float8 as qty, m.unit, ls.last::date::text as "lastSold",
          (current_date - (ls.last at time zone ${c.tz})::date)::int as "daysSince",
          case when m.purchase_price_paise is not null then round(m.stock_qty * m.purchase_price_paise)::int end as "costValue"
        from menu_items m left join lateral (
          select max(i.issued_at) as last from order_items oi join invoices i on i.order_id = oi.order_id and i.document_type <> 'credit_note' where oi.menu_item_id = m.id) ls on true
        where m.outlet_id = ${c.outletId} and m.archived_at is null and m.track_stock and m.stock_qty > 0
      ) x where "daysSince" is null or "daysSince" >= ${c.days} order by "daysSince" desc nulls first`) },
  { key: 'khata-dues', group: 'stock', asOf: true, types: ['kirana'], columns: [{ key: 'name', kind: 'text' }, { key: 'phone', kind: 'text' }, money('balance'), { key: 'lastCredit', kind: 'date' }, { key: 'lastPayment', kind: 'date' }, { key: 'daysSincePayment', kind: 'int' }],
    run: (trx, c) => rows(trx, sql`
      select cu.name, coalesce(cu.phone, '') as phone, sum(l.amount_paise)::int as balance,
        max(l.created_at) filter (where l.kind = 'sale_credit')::date::text as "lastCredit", max(l.created_at) filter (where l.kind = 'payment')::date::text as "lastPayment",
        (current_date - max(l.created_at) filter (where l.kind = 'payment')::date)::int as "daysSincePayment"
      from ledger_entries l join customers cu on cu.id = l.customer_id
      where l.outlet_id = ${c.outletId} group by cu.id having sum(l.amount_paise) > 0 order by balance desc`) },

  // ------------------------------------------------------------ garage
  { key: 'revenue-mix', group: 'sales', types: ['garage'], columns: [{ key: 'kind', kind: 'text' }, { key: 'lines', kind: 'int', total: true }, money('revenue'), money('cost'), money('margin')],
    run: (trx, c) => rows(trx, sql`
      with sl as (${lines(c)})
      select case kind when 'service' then 'Labour' when 'part' then 'Parts' else 'Other' end as kind, count(*)::int as lines, sum(taxable)::int as revenue,
        coalesce(round(sum(qty * cost)), 0)::int as cost,
        -- parts sold without a buying price have no knowable margin, so none is shown
        case when kind <> 'service' and bool_or(cost is null) then null else (sum(taxable) - coalesce(round(sum(qty * cost)), 0))::int end as margin
      from sl group by kind order by revenue desc`) },
  { key: 'service-sales', group: 'sales', types: ['garage'], columns: [{ key: 'name', kind: 'text' }, { key: 'hsn', kind: 'text' }, { key: 'qty', kind: 'qty' }, { key: 'unit', kind: 'text' }, money('taxable'), money('tax'), money('total')], run: itemSales('service') },
  { key: 'parts-usage', group: 'stock', types: ['garage'], columns: [{ key: 'name', kind: 'text' }, { key: 'qty', kind: 'qty' }, money('revenue'), money('cost'), money('margin'), { key: 'inStock', kind: 'qty' }],
    run: (trx, c) => rows(trx, sql`
      with sl as (${lines(c)})
      select sl.name, round(sum(sl.qty), 3)::float8 as qty, sum(sl.taxable)::int as revenue,
        case when bool_and(sl.cost is not null) then round(sum(sl.qty * sl.cost))::int end as cost,
        case when bool_and(sl.cost is not null) then (sum(sl.taxable) - round(sum(sl.qty * sl.cost)))::int end as margin, max(m.stock_qty)::float8 as "inStock"
      from sl left join menu_items m on m.id = sl.item_id where sl.kind = 'part' group by sl.name order by sum(sl.taxable) desc`) },
  { key: 'jobs-list', group: 'service', types: ['garage'], columns: [{ key: 'jobNo', kind: 'int' }, { key: 'date', kind: 'date' }, { key: 'vehicle', kind: 'text' }, { key: 'owner', kind: 'text' }, { key: 'status', kind: 'text' }, { key: 'turnaroundDays', kind: 'int' }, money('total')],
    run: (trx, c) => rows(trx, sql`
      select j.job_no as "jobNo", ${dateOf('j.created_at', c)}::text as date, v.reg_no as vehicle, coalesce(cu.name, '-') as owner, j.status,
        case when o.closed_at is not null then round(extract(epoch from (o.closed_at - j.created_at)) / 86400)::int end as "turnaroundDays", inv.total_paise as total
      from job_cards j join vehicles v on v.id = j.vehicle_id join orders o on o.id = j.order_id left join customers cu on cu.id = v.customer_id
        left join invoices inv on inv.order_id = j.order_id and inv.document_type <> 'credit_note'
      where j.outlet_id = ${c.outletId} and ${between('j.created_at', c)} order by j.job_no desc`) },
  { key: 'open-jobs', group: 'service', asOf: true, types: ['garage'], columns: [{ key: 'jobNo', kind: 'int' }, { key: 'vehicle', kind: 'text' }, { key: 'owner', kind: 'text' }, { key: 'status', kind: 'text' }, { key: 'ageDays', kind: 'int' }, { key: 'promised', kind: 'date' }, { key: 'lateDays', kind: 'int' }, money('subtotal')],
    run: (trx, c) => rows(trx, sql`
      select j.job_no as "jobNo", v.reg_no as vehicle, coalesce(cu.name, '-') as owner, j.status, (current_date - (j.created_at at time zone ${c.tz})::date)::int as "ageDays",
        (j.promised_at at time zone ${c.tz})::date::text as promised,
        case when j.promised_at < now() then (current_date - (j.promised_at at time zone ${c.tz})::date)::int end as "lateDays",
        (select coalesce(sum(oi.qty * (oi.unit_price_paise + oi.modifier_total_paise)), 0)::int from order_items oi where oi.order_id = j.order_id and oi.status <> 'voided') as subtotal
      from job_cards j join vehicles v on v.id = j.vehicle_id left join customers cu on cu.id = v.customer_id
      where j.outlet_id = ${c.outletId} and j.status in ('received', 'inspecting', 'estimate', 'approved', 'in_progress', 'ready') order by j.created_at`) },
  { key: 'service-due', group: 'service', asOf: true, param: { key: 'days', default: 180, max: 730 }, types: ['garage'], columns: [{ key: 'vehicle', kind: 'text' }, { key: 'owner', kind: 'text' }, { key: 'phone', kind: 'text' }, { key: 'lastService', kind: 'date' }, { key: 'daysSince', kind: 'int' }, { key: 'odometer', kind: 'int' }],
    run: (trx, c) => rows(trx, sql`
      select * from (
        select v.reg_no as vehicle, coalesce(cu.name, '-') as owner, coalesce(cu.phone, '') as phone, (last.at at time zone ${c.tz})::date::text as "lastService",
          (current_date - (last.at at time zone ${c.tz})::date)::int as "daysSince", last.km as odometer
        from vehicles v left join customers cu on cu.id = v.customer_id
          join lateral (select o.closed_at as at, j.odometer_km as km from job_cards j join orders o on o.id = j.order_id where j.vehicle_id = v.id and j.status = 'delivered' order by o.closed_at desc limit 1) last on true
        where v.archived_at is null and v.tenant_id = (select tenant_id from outlets where id = ${c.outletId})
          and not exists (select 1 from job_cards oj where oj.vehicle_id = v.id and oj.status in ('received', 'inspecting', 'estimate', 'approved', 'in_progress', 'ready'))
      ) x where "daysSince" >= ${c.days} order by "daysSince" desc`) },

  // ------------------------------------------------------------ purchases (kirana, garage)
  { key: 'purchases-by-vendor', group: 'purchases', types: SHOP, columns: [{ key: 'vendor', kind: 'text' }, { key: 'receipts', kind: 'int', total: true }, { key: 'products', kind: 'int' }, money('spent')],
    run: (trx, c) => rows(trx, sql`
      select coalesce(v.name, 'No vendor') as vendor, count(*)::int as receipts, count(distinct s.item_id)::int as products, coalesce(round(sum(s.qty_delta * s.unit_cost_paise)), 0)::int as spent
      from stock_movements s left join vendors v on v.id = s.vendor_id
      where s.outlet_id = ${c.outletId} and s.kind = 'purchase' and ${between('s.created_at', c)} group by 1 order by spent desc`) },
  { key: 'vendor-payables', group: 'purchases', asOf: true, types: ALL, columns: [{ key: 'vendor', kind: 'text' }, money('billed'), money('paid'), money('balance'), { key: 'lastBill', kind: 'date' }],
    run: (trx, c) => rows(trx, sql`
      select v.name as vendor, coalesce(r.billed, 0)::int as billed, coalesce(x.paid, 0)::int as paid, (coalesce(r.billed, 0) - coalesce(x.paid, 0))::int as balance, r.last::text as "lastBill"
      from vendors v
      left join (select vendor_id, sum(amount_paise) as billed, max((received_at at time zone ${c.tz})::date) as last from purchase_receipts where outlet_id = ${c.outletId} group by 1) r on r.vendor_id = v.id
      left join (select vendor_id, sum(amount_paise) as paid from vendor_payments where outlet_id = ${c.outletId} group by 1) x on x.vendor_id = v.id
      where r.billed is not null or x.paid is not null order by (coalesce(r.billed, 0) - coalesce(x.paid, 0)) desc, v.name`) },
  { key: 'purchase-orders', group: 'purchases', types: ALL, columns: [{ key: 'poNo', kind: 'int' }, { key: 'date', kind: 'date' }, { key: 'vendor', kind: 'text' }, { key: 'status', kind: 'text' }, { key: 'expected', kind: 'date' }, money('ordered'), { key: 'receivedPct', kind: 'pct' }],
    run: (trx, c) => rows(trx, sql`
      select p.po_no as "poNo", (p.created_at at time zone ${c.tz})::date::text as date, v.name as vendor, p.status, p.expected_on::text as expected,
        (select coalesce(sum(round(l.qty * l.unit_cost_paise)), 0)::int from purchase_order_lines l where l.po_id = p.id) as ordered,
        (select round(coalesce(sum(least(l.received_qty, l.qty)) / nullif(sum(l.qty), 0), 0) * 100, 1)::float8 from purchase_order_lines l where l.po_id = p.id) as "receivedPct"
      from purchase_orders p join vendors v on v.id = p.vendor_id
      where p.outlet_id = ${c.outletId} and p.status <> 'draft' and ${between('p.created_at', c)} order by p.po_no desc`) },
];

export const reportFor = (type: BusinessType, key: string) => REPORTS.find((r) => r.key === key && r.types.includes(type));
