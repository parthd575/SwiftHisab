import type { PrintSettings } from '@pos/shared';

type Margins = Pick<PrintSettings, 'marginTop' | 'marginBottom' | 'marginLeft' | 'marginRight'>;
export const END_MAX = 20;
/** Narrow paper has little room to give away before item names stop fitting. */
export const sideMax = (paperMm: 58 | 80) => (paperMm === 58 ? 3 : 8);
const mm = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));

/** Margins in whole mm that fit the paper, whatever was typed. */
export const fitMargins = (p: Margins & Pick<PrintSettings, 'paperMm'>): Margins => ({
  marginTop: mm(p.marginTop, END_MAX), marginBottom: mm(p.marginBottom, END_MAX),
  marginLeft: mm(p.marginLeft, sideMax(p.paperMm)), marginRight: mm(p.marginRight, sideMax(p.paperMm)),
});

/** Printable width and edge spacing, shared by the bill and the kitchen ticket. */
export function slipStyle(p: PrintSettings) {
  const m = fitMargins(p);
  return { width: p.paperMm === 58 ? '48mm' : '72mm', padding: `${m.marginTop}mm ${m.marginRight}mm ${m.marginBottom}mm ${m.marginLeft}mm` };
}
