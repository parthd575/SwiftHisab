import { CamelCasePlugin, Kysely, PostgresDialect, sql, type Transaction } from 'kysely';
import pg from 'pg';
import { config } from './config.ts';
import type { DB } from './db-types.ts';

// bigint (counters, seq) fits comfortably in a JS number for our ranges.
pg.types.setTypeParser(20, (v) => Number(v));
// numeric holds quantities and stock (kg, litre), never money (money is integer paise), so a JS number is exact enough.
pg.types.setTypeParser(1700, (v) => Number(v));

export type Trx = Transaction<DB>;

export const db = new Kysely<DB>({
  dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: config.databaseUrl, max: 20 }) }),
  plugins: [new CamelCasePlugin({ maintainNestedObjectKeys: true })],
});

/**
 * Tenant isolation rests on Postgres row-level security, which a superuser or a BYPASSRLS role silently skips: connected as one, every
 * query that relies on it (customers, orders, bills, reports...) returns every business's rows. Refuse to run like that.
 * DATABASE_URL must be the app role (pos_app); the owner role is only for migrations (MIGRATION_DATABASE_URL).
 */
export async function assertRowSecurity(): Promise<void> {
  const r = await sql<{ name: string; bypass: boolean }>`select current_user as name, (rolsuper or rolbypassrls) as bypass from pg_roles where rolname = current_user`.execute(db);
  const me = r.rows[0];
  if (!me || me.bypass) {
    throw new Error(`DATABASE_URL connects as "${me?.name ?? '?'}", a role that bypasses row-level security, so businesses would see each other's data. `
      + 'Point DATABASE_URL at the app role (pos_app) and keep the owner role for MIGRATION_DATABASE_URL only.');
  }
}

/**
 * Runs `fn` in a transaction scoped to one tenant. `app.tenant_id` is set with
 * SET LOCAL semantics, so Postgres row-level security isolates every query.
 */
export function withTenant<T>(tenantId: string, fn: (trx: Trx) => Promise<T>): Promise<T> {
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.tenant_id', ${tenantId}, true)`.execute(trx);
    return fn(trx);
  });
}
