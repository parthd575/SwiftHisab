/** A counter bill that is still open (or issued and unpaid), as the order list returns it. */
export interface HeldBill { id: string; subtotalPaise: number; status: 'open' | 'billed'; customerName?: string | null; openedAt?: string }
