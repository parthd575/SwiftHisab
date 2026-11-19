/** Paise -> display string with Indian digit grouping. Whole rupees drop the decimals. */
const whole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const fraction = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });

export function formatMoney(paise: number): string {
  return paise % 100 === 0 ? whole.format(paise / 100) : fraction.format(paise / 100);
}

/** "1,250.50" / "₹250" -> paise; null when it is not a valid non-negative amount with at most 2 decimals. */
export function parseRupees(input: string): number | null {
  const s = input.replace(/[₹,\s]/g, '');
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(parseFloat(s) * 100) : null;
}

/** paise -> editable text ("250", "250.5") for inputs. */
export const rupeesText = (paise: number): string => String(paise / 100);

/** Whole-rupee display for overview screens (dashboards summarise; bills and ledgers keep paise via formatMoney). */
export const formatRupees = (paise: number): string => whole.format(Math.round(paise / 100));
