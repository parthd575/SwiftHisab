/** GST Rule 46: serial number max 16 chars, only letters, digits, '-' and '/'. */
export type DocumentType = 'tax_invoice' | 'bill_of_supply' | 'credit_note';

const SERIES_PREFIX: Record<DocumentType, string> = {
  tax_invoice: '',
  bill_of_supply: 'B',
  credit_note: 'C',
};

export function seriesFor(doc: DocumentType): string {
  return doc;
}

/** Indian financial year (Apr-Mar) as a 4-digit code, e.g. 2026-11-20 -> "2627". */
export function financialYear(date: Date, timeZone = 'Asia/Kolkata'): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: 'numeric' }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')!.value);
  const month = Number(parts.find((p) => p.type === 'month')!.value);
  const start = month >= 4 ? year : year - 1;
  return `${String(start).slice(-2)}${String(start + 1).slice(-2)}`;
}

export function formatInvoiceNumber(doc: DocumentType, outletPrefix: string, fy: string, seq: number): string {
  const number = `${SERIES_PREFIX[doc]}${outletPrefix}${fy}-${String(seq).padStart(6, '0')}`;
  if (number.length > 16) throw new Error(`invoice number ${number} exceeds 16 characters (Rule 46)`);
  return number;
}
