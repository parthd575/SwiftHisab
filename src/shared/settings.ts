/** Per-outlet preferences stored as JSON. Defaults live here so the API validates and the UI renders from one definition. */
export interface PrintSettings {
  paperMm: 58 | 80; showLogo: boolean; showPhone: boolean; showGstin: boolean; showFssai: boolean; showHsn: boolean; showTaxBreakup: boolean;
  header: string; footer: string; copies: 1 | 2 | 3; autoPrintBill: boolean; autoPrintKot: boolean; kotFont: 'normal' | 'large';
  /** Blank space at the edges of the bill and the kitchen ticket, in mm. */
  marginTop: number; marginBottom: number; marginLeft: number; marginRight: number;
}
export interface KitchenSettings { warnMin: number; lateMin: number; slowTableMin: number; askGuests: boolean }
export interface OutletSettings { print: PrintSettings; kitchen: KitchenSettings }

export const DEFAULT_SETTINGS: OutletSettings = {
  print: { paperMm: 80, showLogo: true, showPhone: true, showGstin: true, showFssai: true, showHsn: false, showTaxBreakup: true, header: '', footer: 'Thank you! Visit again.', copies: 1, autoPrintBill: false, autoPrintKot: false, kotFont: 'large', marginTop: 2, marginBottom: 2, marginLeft: 0, marginRight: 0 },
  kitchen: { warnMin: 10, lateMin: 20, slowTableMin: 45, askGuests: true },
};

/** Stored JSON may predate newer keys: fill gaps from defaults so callers never see undefined. */
export function mergeSettings(raw: unknown): OutletSettings {
  const r = (raw ?? {}) as { print?: Partial<PrintSettings>; kitchen?: Partial<KitchenSettings> };
  return { print: { ...DEFAULT_SETTINGS.print, ...r.print }, kitchen: { ...DEFAULT_SETTINGS.kitchen, ...r.kitchen } };
}
