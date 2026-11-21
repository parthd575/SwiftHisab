import { isDecimalUnit, uuidv7 } from '@pos/shared';
import { sql } from 'kysely';
import type { Trx } from '../../lib/db.ts';
import type { StockMovementsTable } from '../../lib/db-types.ts';
import { conflict, unprocessable } from '../../lib/errors.ts';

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

/**
 * A kirana store sells only what is on the shelf, unless the owner allows selling below zero.
 * Called before lines are added to (or enlarged in) a bill; `wants` is what is being added, `excludeLineId` the line being resized.
 */
export async function isKirana(trx: Trx, tenantId: string): Promise<boolean> {
  return (await trx.selectFrom('tenants').select('businessType').where('id', '=', tenantId).executeTakeFirst())?.businessType === 'kirana';
}

export async function assertInStock(trx: Trx, a: { tenantId: string; outlet: { allowNegativeStock: boolean }; orderId: string; wants: { id: string; name: string; unit: string; trackStock: boolean; stockQty: number; qty: number }[]; excludeLineId?: string }) {
  if (a.outlet.allowNegativeStock) return;
  const tracked = a.wants.filter((w) => w.trackStock);
  if (!tracked.length) return;
  if (!(await isKirana(trx, a.tenantId))) return;
  const inBill = await trx.selectFrom('orderItems').select(['menuItemId', sql<number>`sum(qty)`.as('qty')])
    .where('orderId', '=', a.orderId).where('status', '!=', 'voided').where('menuItemId', 'in', tracked.map((w) => w.id))
    .$if(!!a.excludeLineId, (q) => q.where('id', '!=', a.excludeLineId!)).groupBy('menuItemId').execute();
  const have = new Map(inBill.map((r) => [r.menuItemId, Number(r.qty)]));
  const asked = new Map<string, number>();
  for (const w of tracked) asked.set(w.id, (asked.get(w.id) ?? 0) + w.qty);
  for (const w of tracked) {
    if ((have.get(w.id) ?? 0) + (asked.get(w.id) ?? 0) > w.stockQty + 1e-9) {
      const left = Math.max(0, w.stockQty);
      throw conflict('out_of_stock', `${w.name}: only ${left} ${w.unit} in stock`);
    }
  }
}
