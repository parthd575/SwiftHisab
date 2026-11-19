import type { Trx } from './db.ts';
import { unprocessable } from './errors.ts';

/** FKs only prove a row exists in the tenant; this proves it belongs to the outlet. */
export async function assertInOutlet(
  trx: Trx,
  table: 'categories' | 'stations' | 'floors' | 'menuItems' | 'modifierGroups' | 'diningTables',
  ids: string[],
  outletId: string,
): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;
  const rows = await trx.selectFrom(table).select('id').where('id', 'in', unique).where('outletId', '=', outletId).execute();
  if (rows.length !== unique.length) throw unprocessable('invalid_reference', `Some ${table} ids do not belong to this outlet`);
}
