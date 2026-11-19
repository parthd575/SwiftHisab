// Dev-only: backfills ~45 days of realistic sales for the demo outlet so the dashboard has something to show.
// Writes straight to the DB (invoices are append-only through the API) and refuses to run twice.
// Usage: node --env-file=.env scripts/seed-history.ts
import pg from 'pg';
import { computeInvoice, financialYear, formatInvoiceNumber, uuidv7 } from '@pos/shared';

const db = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
await db.connect();
const { rows: [outlet] } = await db.query(`select o.* from outlets o join tenants t on t.id = o.tenant_id where t.slug = 'demo' limit 1`);
if (!outlet) throw new Error('run scripts/seed.ts first');
if ((await db.query(`select 1 from orders where outlet_id = $1 and external_ref = 'history-seed' limit 1`, [outlet.id])).rowCount) { console.log('history already seeded'); process.exit(0); }
const { rows: menu } = await db.query(`select id, name, base_price_paise, gst_rate_bps, hsn_sac from menu_items where outlet_id = $1 and archived_at is null`, [outlet.id]);

let seed = 42; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T>(xs: [T, number][]) => { let r = rnd() * xs.reduce((a, [, w]) => a + w, 0); for (const [v, w] of xs) if ((r -= w) <= 0) return v; return xs[0]![0]; };
const HOUR_W: [number, number][] = [[9, 3], [10, 5], [11, 8], [12, 14], [13, 18], [14, 12], [15, 7], [16, 8], [17, 10], [18, 13], [19, 18], [20, 20], [21, 11], [22, 4]];
const POPULAR = new Map(menu.map((m, i) => [m.id, 1 + ((i * 7) % 5) * 0.9]));
const ist = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
let bills = 0;

for (let back = 44; back >= 0; back--) {
  const day = new Date(Date.now() - back * 86_400_000), dow = new Date(ist.format(day)).getUTCDay();
  const n = Math.round((24 + (45 - back) * 0.5 + (dow === 0 || dow === 6 ? 16 : 0) + rnd() * 10) * (back === 0 ? 0.35 : 1)); // growth + weekend lift; today partial
  for (let k = 0; k < n; k++) {
    const hour = pick(HOUR_W), at = new Date(new Date(`${ist.format(day)}T00:00:00+05:30`).getTime() + (hour * 60 + Math.floor(rnd() * 60)) * 60_000);
    if (at > new Date()) continue;
    const lines = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => { const m = pick(menu.map((x) => [x, POPULAR.get(x.id)!] as [typeof x, number])); return { id: uuidv7(), name: m.name, qty: 1 + Math.floor(rnd() * 3), unitPricePaise: m.base_price_paise, gstRateBps: m.gst_rate_bps, hsnSac: m.hsn_sac }; });
    const disc = rnd() < 0.06 ? { type: 'percent' as const, bps: 1000 } : null;
    const c = computeInvoice({ lines, pricesIncludeTax: false, taxMode: 'regular', discount: disc });
    const channel = pick<string>([['dine_in', 60], ['takeaway', 20], ['zomato', 12], ['swiggy', 8]]);
    const method = pick<string>([['upi', 45], ['cash', 38], ['card', 14], ['other', 3]]);
    const orderId = uuidv7(), invId = uuidv7(), fy = financialYear(at), tid = outlet.tenant_id;
    const { rows: [{ n: seq }] } = await db.query(`select next_counter($1, $2, $3) as n`, [tid, outlet.id, `inv:tax_invoice:${fy}`]);
    await db.query(`insert into orders (id, tenant_id, outlet_id, channel, status, opened_at, closed_at, external_ref) values ($1,$2,$3,$4,'settled',$5,$5,'history-seed')`, [orderId, tid, outlet.id, channel, at]);
    await db.query(`insert into invoices (id, tenant_id, outlet_id, order_id, document_type, series, fy, seq, number, prices_include_tax, gross_paise, discount_paise, service_charge_paise, taxable_paise, cgst_paise, sgst_paise, round_off_paise, total_paise, customer, seller, lines, tax_breakup, issued_at)
      values ($1,$2,$3,$4,'tax_invoice','tax_invoice',$5,$6,$7,false,$8,$9,0,$10,$11,$12,$13,$14,'{}',$15,$16,$17,$18)`,
      [invId, tid, outlet.id, orderId, fy, seq, formatInvoiceNumber('tax_invoice', outlet.invoice_prefix, fy, seq), c.grossPaise, c.discountPaise, c.taxablePaise, c.cgstPaise, c.sgstPaise, c.roundOffPaise, c.totalPaise,
        JSON.stringify({ name: outlet.name }), JSON.stringify(c.lines), JSON.stringify({ slabs: c.slabs, serviceChargeBps: 0 }), at]);
    await db.query(`insert into payments (id, tenant_id, outlet_id, order_id, invoice_id, kind, method, amount_paise, status, created_at, captured_at) values ($1,$2,$3,$4,$5,'payment',$6,$7,'captured',$8,$8)`, [uuidv7(), tid, outlet.id, orderId, invId, method, c.totalPaise, at]);
    bills++;
  }
}
await db.end();
console.log(`seeded ${bills} historical bills`);
