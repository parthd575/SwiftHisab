import { roleAtLeast } from '@pos/shared';
import { withTenant, type Trx } from './db.ts';
import { AppError, forbidden } from './errors.ts';
import { afterFailure, forget, guess, LIMITS } from './throttle.ts';
import { verifySecret } from './password.ts';
import type { AuthContext } from '../plugins/auth.ts';

export interface ApprovalInput { staffCode: string; pin: string }

/**
 * A refused approval throws, which rolls back the caller's transaction, so the failed attempt cannot be counted inside it.
 * The error handler calls `record` afterwards, in a transaction of its own.
 */
export class ApprovalRejected extends AppError {
  private tenantId: string;
  private approverId: string | null;
  constructor(tenantId: string, approverId: string | null) {
    super(403, 'approval_invalid', 'Approval credentials were rejected');
    this.tenantId = tenantId; this.approverId = approverId;
  }
  async record(): Promise<void> {
    const id = this.approverId;
    if (!id) return;
    await withTenant(this.tenantId, async (trx) => {
      const u = await trx.selectFrom('users').select(['failedAttempts', 'lockedUntil']).where('id', '=', id).forUpdate().executeTakeFirst();
      if (u) await trx.updateTable('users').set(afterFailure(u, LIMITS.pinAccount)).where('id', '=', id).execute();
    });
  }
}

/**
 * Sensitive actions (post-KOT voids, discounts, cancellations, credit notes) need a manager.
 * A manager/owner acts as their own approver; anyone else must present a manager's staff code + PIN.
 * Returns the approving user id so it can be stored in the audit trail.
 */
export async function resolveApprover(trx: Trx, auth: AuthContext, approval?: ApprovalInput, opts: { confirmSelf?: boolean } = {}): Promise<string> {
  // `confirmSelf` is for actions only a manager may take (a custom discount): an owner needs nothing, a manager must re-enter their own PIN.
  if (roleAtLeast(auth.role, 'manager') && !(opts.confirmSelf && auth.role !== 'owner')) return auth.userId;
  if (!approval) throw forbidden('approval_required', 'Manager approval (staffCode + pin) is required for this action');

  const asker = `approval:${auth.tenantId}:${auth.userId}`;
  guess(asker, LIMITS.perCaller);
  const approver = await trx.selectFrom('users')
    .select(['id', 'role', 'pinHash', 'active', 'failedAttempts', 'lockedUntil'])
    .where('staffCode', '=', approval.staffCode).executeTakeFirst();
  const locked = approver?.lockedUntil && approver.lockedUntil > new Date();
  const ok = await verifySecret(approval.pin, approver?.pinHash);
  if (!approver || !approver.active || locked || !ok || !roleAtLeast(approver.role, 'manager')) {
    throw new ApprovalRejected(auth.tenantId, approver && !locked ? approver.id : null);
  }
  forget(asker);
  if (opts.confirmSelf && approver.id !== auth.userId) throw forbidden('approval_invalid', 'Enter your own staff code and PIN to confirm this');
  if (approver.failedAttempts > 0) {
    await trx.updateTable('users').set({ failedAttempts: 0, lockedUntil: null }).where('id', '=', approver.id).execute();
  }
  return approver.id;
}
