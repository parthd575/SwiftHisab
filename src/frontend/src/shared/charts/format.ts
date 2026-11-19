const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });
const count = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
/** Axis/tile style: ₹12K, ₹1.2L. Full figures live in tooltips and tables. */
export const compactMoney = (paise: number) => money.format(paise / 100);
export const compactCount = (n: number) => count.format(n);

/** Round axis maximum + evenly spaced clean ticks (1/2/2.5/5 x 10^k). */
export function niceScale(max: number, target = 4): { max: number; ticks: number[] } {
  if (max <= 0) return { max: 1, ticks: [0, 1] };
  const raw = max / target, pow = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * pow >= raw) ?? 10) * pow;
  const top = Math.ceil(max / step) * step;
  return { max: top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) };
}

export function delta(cur: number, prev: number): { pct: number | null; dir: 'up' | 'down' | 'flat' } {
  if (prev === 0) return { pct: null, dir: cur > 0 ? 'up' : 'flat' };
  const pct = ((cur - prev) / prev) * 100;
  return { pct, dir: Math.abs(pct) < 0.05 ? 'flat' : pct > 0 ? 'up' : 'down' };
}
