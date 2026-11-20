import { roleAtLeast } from '@pos/shared';
import type { Trx } from './db.ts';
import { forbidden } from './errors.ts';
import { verifySecret } from './password.ts';
import type { AuthContext } from '../plugins/auth.ts';

export interface ApprovalInput { staffCode: string; pin: string }

const MAX_ATTEMPTS = 5;

/**
 * Sensitive actions (post-KOT voids, discounts, cancellations, credit notes) need a manager.
 * A manager/owner acts as their own approver; anyone else must present a manager's staff code + PIN.
 * Returns the approving user id so it can be stored in the audit trail.
 */
export async function resolveApprover(trx: Trx, auth: AuthContext, approval?: ApprovalInput, opts: { confirmSelf?: boolean } = {}): Promise<string> {
  // `confirmSelf` is for actions only a manager may take (a custom discount): an owner needs nothing, a manager must re-enter their own PIN.
  if (roleAtLeast(auth.role, 'manager') && !(opts.confirmSelf && auth.role !== 'owner')) return auth.userId;
  if (!approval) throw forbidden('approval_required', 'Manager approval (staffCode + pin) is required for this action');

  const approver = await trx.selectFrom('users')
    .select(['id', 'role', 'pinHash', 'active', 'failedAttempts', 'lockedUntil'])
    .where('staffCode', '=', approval.staffCode).executeTakeFirst();
  const locked = approver?.lockedUntil && approver.lockedUntil > new Date();
  const ok = await verifySecret(approval.pin, approver?.pinHash);
  if (!approver || !approver.active || locked || !ok || !roleAtLeast(approver.role, 'manager')) {
    if (approver && !locked) {
      const attempts = approver.failedAttempts + 1;
      await trx.updateTable('users').set({
        failedAttempts: attempts,
        lockedUntil: attempts >= MAX_ATTEMPTS ? new Date(Date.now() + 15 * 60_000) : null,
      }).where('id', '=', approver.id).execute();
    }
    throw forbidden('approval_invalid', 'Approval credentials were rejected');
  }
  if (opts.confirmSelf && approver.id !== auth.userId) throw forbidden('approval_invalid', 'Enter your own staff code and PIN to confirm this');
  if (approver.failedAttempts > 0) {
    await trx.updateTable('users').set({ failedAttempts: 0, lockedUntil: null }).where('id', '=', approver.id).execute();
  }
  return approver.id;
}
