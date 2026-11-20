// Set a business's plan, status and remaining days. Used by SwiftHisab staff until billing is automated.
//   npm run subscription -w @pos/backend -- <slug> <trial|active|past_due|cancelled> <days> [free|pro]
import pg from 'pg';

const [slug, status, days, plan = 'pro'] = process.argv.slice(2);
if (!slug || !['trial', 'active', 'past_due', 'cancelled'].includes(status ?? '') || !/^-?\d+$/.test(days ?? '') || !['free', 'pro'].includes(plan)) {
  console.error('usage: subscription <slug> <trial|active|past_due|cancelled> <days from now (negative = already ended)> [free|pro]');
  process.exit(1);
}
const db = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
await db.connect();
const r = await db.query(
  "update tenants set subscription_status = $2, plan = $4, subscription_ends_at = now() + ($3 || ' days')::interval where slug = $1 returning slug, plan, subscription_status, subscription_ends_at",
  [slug, status, days, plan],
);
await db.end();
if (!r.rowCount) { console.error(`no business with slug "${slug}"`); process.exit(1); }
console.log(r.rows[0]);
