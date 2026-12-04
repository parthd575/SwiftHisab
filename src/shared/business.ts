/** The kinds of business SwiftHisab serves. The platform admin picks one per client; the app loads that profile after login. */
export const BUSINESS_TYPES = ['restaurant', 'garage', 'kirana'] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];
export const isBusinessType = (v: unknown): v is BusinessType => (BUSINESS_TYPES as readonly string[]).includes(v as string);

/** Payee name in every UPI code: what a payment app shows until it has looked up the real account name. */
export const UPI_PAYEE = 'SwiftHisab POS';
