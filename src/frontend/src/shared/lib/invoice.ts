/** An order can carry several bills over its life (a re-issued bill replaces the one a credit note cancelled). The one that counts is the latest not cancelled. */
export interface InvoiceRef { id: string; documentType: string; originalInvoiceId?: string | null }
export function currentInvoice<T extends InvoiceRef>(invoices: T[]): T | undefined {
  const cancelled = new Set(invoices.filter((i) => i.documentType === 'credit_note').map((i) => i.originalInvoiceId));
  const bills = invoices.filter((i) => i.documentType !== 'credit_note');
  return bills.filter((i) => !cancelled.has(i.id)).at(-1) ?? bills.at(-1);
}
