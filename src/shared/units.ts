/** Units an item can be sold in. Weighed/measured units may be fractional (0.25 kg); counted ones are whole numbers. One definition for the API check and the UI. */
export const UNITS = ['pc', 'kg', 'g', 'l', 'ml', 'm', 'dozen', 'pack', 'box', 'hr'] as const;
export type Unit = (typeof UNITS)[number];
const DECIMAL = new Set<string>(['kg', 'g', 'l', 'ml', 'm', 'hr']);
export const isDecimalUnit = (u: string): boolean => DECIMAL.has(u);

/** 0.25 -> "0.25", 2 -> "2", 1.5 -> "1.5" (never trailing zeros, at most 3 decimals). */
export const formatQty = (q: number): string => String(Math.round(q * 1000) / 1000);

/** True when `qty` is allowed for `unit`: positive, at most 3 decimals, whole unless the unit is measured. */
export function validQty(unit: string, qty: number): boolean {
  return qty > 0 && Math.abs(Math.round(qty * 1000) / 1000 - qty) < 1e-9 && (isDecimalUnit(unit) || Number.isInteger(qty));
}
