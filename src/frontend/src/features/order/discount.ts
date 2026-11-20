import { askApproval, type ApprovalCreds } from '../../shared/lib/approval.ts';

/** What the bill sheet hands back: a preset percentage, or a custom amount/percentage that only managers and owners may give. */
export interface DiscountChoice { discountBps: number; discountPaise: number; custom: boolean }
export const noDiscount: DiscountChoice = { discountBps: 0, discountPaise: 0, custom: false };

/**
 * Who has to say yes. No discount: nobody. A preset: a manager (a manager or owner approves themselves, staff enter a manager's PIN).
 * A custom discount: an owner needs nothing, a manager re-enters their own PIN. `null` means they cancelled. The server re-checks all of it.
 */
export const approveDiscount = (d: DiscountChoice): Promise<ApprovalCreds | null | undefined> =>
  d.discountBps || d.discountPaise ? askApproval({ confirmSelf: d.custom }) : Promise.resolve(undefined);
