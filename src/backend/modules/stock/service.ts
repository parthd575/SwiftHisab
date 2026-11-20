import { isDecimalUnit, uuidv7 } from '@pos/shared';
import { sql } from 'kysely';
import type { Trx } from '../../lib/db.ts';
import type { StockMovementsTable } from '../../lib/db-types.ts';
import { unprocessable } from '../../lib/errors.ts';

export function assertQty(unit: string, qty: number, name: string): void {
  if (!(qty > 0)) throw unprocessable('invalid_quantity', `${name}: quantity must be more than zero`);
  if (Math.abs(Math.round(qty * 1000) / 1000 - qty) > 1e-9) throw unprocessable('invalid_quantity', `${name}: at most 3 decimal places`);
  if (!isDecimalUnit(unit) && !Number.isInteger(qty)) throw unprocessable('invalid_quantity', `${name} is sold by the ${unit}: use a whole number`);
}

interface Move { tenantId: string; outletId: string; itemId: string; kind: StockMovementsTable['kind']; qtyDelta: number; orderId?: string | null; note?: string | null; unitCostPaise?: number | null; vendorId?: string | null; userId: string }

/** The only way stock changes: one ledger row, and the running total on the item moves with it in the same transaction. */
export async function moveStock(trx: Trx, m: Move): Promise<number> {
  await trx.insertInto('stockMovements').values({
    id: uuidv7(), tenantId: m.tenantId, outletId: m.outletId, itemId: m.itemId, kind: m.kind, qtyDelta: m.qtyDelta,
    unitCostPaise: m.unitCostPaise ?? null, vendorId: m.vendorId ?? null, orderId: m.orderId ?? null, note: m.note ?? null, createdBy: m.userId,
  }).execute();
  const row = await trx.updateTable('menuItems').set({ stockQty: sql<number>`stock_qty + ${m.qtyDelta}` }).where('id', '=', m.itemId).returning('stockQty').executeTakeFirstOrThrow();
  return row.stockQty;
}

/** Sold (or returned) quantities of an order's tracked items, summed per product. Voided lines never touch stock. */
export async function trackedLines(trx: Trx, orderId: string) {
  const rows = await trx.selectFrom('orderItems as i').innerJoin('menuItems as m', 'm.id', 'i.menuItemId')
    .select(['i.menuItemId as itemId', sql<number>`sum(i.qty)`.as('qty')])
    .where('i.orderId', '=', orderId).where('i.status', '!=', 'voided').where('m.trackStock', '=', true).groupBy('i.menuItemId').execute();
  return rows.map((r) => ({ itemId: r.itemId, qty: Number(r.qty) }));
}
