import { sql } from 'kysely';
import type { Trx } from './db.ts';

/** Gap-free, transactional counter (see next_counter() in the migration). */
export async function nextCounter(trx: Trx, tenantId: string, outletId: string, key: string): Promise<number> {
  const { rows } = await sql<{ n: number }>`select next_counter(${tenantId}::uuid, ${outletId}::uuid, ${key}) as n`.execute(trx);
  return rows[0]!.n;
}

export function localDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
