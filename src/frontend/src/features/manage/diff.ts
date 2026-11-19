import { parseRupees } from '@pos/shared';

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const blank = (v: unknown) => v === '' || v === null || v === undefined;

/**
 * Fields of `form` that differ from `original`. Only these are sent, because the server rejects a PATCH that
 * even mentions owner-only fields from a manager, and because untouched data should never be rewritten.
 * Blank optional text counts as "unchanged" when it was already empty.
 */
export function changed<T extends Record<string, unknown>>(form: T, original: Record<string, unknown>): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(form) as (keyof T & string)[]) {
    const a = form[k], b = original[k];
    if (blank(a) && blank(b)) continue;
    if (blank(a)) continue; // the API cannot clear optional text; ignore rather than send an invalid ''
    if (!same(a, b)) out[k] = a;
  }
  return out;
}

export interface ModRow { id?: string; name: string; price: string }
interface ModOrig { id: string; name: string; priceDeltaPaise: number }

/** Minimal set of API calls to turn the stored choices into the edited rows. */
export function diffModifiers(original: ModOrig[], rows: ModRow[]) {
  const price = (r: ModRow) => parseRupees(r.price || '0') ?? 0;
  const keep = new Set(rows.filter((r) => r.id).map((r) => r.id));
  return {
    create: rows.filter((r) => !r.id && r.name.trim()).map((r) => ({ name: r.name.trim(), priceDeltaPaise: price(r) })),
    update: rows.flatMap((r) => {
      const o = original.find((x) => x.id === r.id);
      return o && (o.name !== r.name.trim() || o.priceDeltaPaise !== price(r)) ? [{ id: o.id, body: { name: r.name.trim(), priceDeltaPaise: price(r) } }] : [];
    }),
    remove: original.filter((o) => !keep.has(o.id)).map((o) => o.id),
  };
}
