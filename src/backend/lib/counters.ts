import { sql } from 'kysely';
import type { Trx } from './db.ts';

/** Gap-free, transactional counter (see next_counter() in the migration). */
export async function nextCounter(trx: Trx, tenantId: string, outletId: string, key: string): Promise<number> {
  const { rows } = await sql<{ n: number }>`select next_counter(${tenantId}::uuid, ${outletId}::uuid, ${key}) as n`.execute(trx);
  return rows[0]!.n;
}

// Building a formatter is far slower than using one, and reports format a date per invoice, so there is one per time zone.
const formatters = new Map<string, Intl.DateTimeFormat>();
export function localDate(date: Date, timeZone: string): string {
  let f = formatters.get(timeZone);
  if (!f) formatters.set(timeZone, f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }));
  return f.format(date);
}

/** The instant a local day starts (`plus` days later). Comparing a timestamp column with this, not the column's date, lets Postgres use its index. */
export const dayStart = (date: string, timeZone: string, plus = 0) => sql`((${date}::date + ${plus}::int)::timestamp at time zone ${timeZone})`;

/** `col` falls on one of the local days from..to, both included. */
export const onDays = (col: string, timeZone: string, from: string, to: string) =>
  sql<boolean>`(${sql.ref(col)} >= ${dayStart(from, timeZone)} and ${sql.ref(col)} < ${dayStart(to, timeZone, 1)})`;
