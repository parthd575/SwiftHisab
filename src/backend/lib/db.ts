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
 * Runs `fn` in a transaction scoped to one tenant. `app.tenant_id` is set with
 * SET LOCAL semantics, so Postgres row-level security isolates every query.
 */
export function withTenant<T>(tenantId: string, fn: (trx: Trx) => Promise<T>): Promise<T> {
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.tenant_id', ${tenantId}, true)`.execute(trx);
    return fn(trx);
  });
}
