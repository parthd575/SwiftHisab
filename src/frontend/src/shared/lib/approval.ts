import { reactive } from 'vue';
import { roleAtLeast } from '@pos/shared';
import { role } from './session.ts';

export interface ApprovalCreds { staffCode: string; pin: string }
export const approvalState = reactive<{ open: boolean; self: boolean; resolve?: (v: ApprovalCreds | null) => void }>({ open: false, self: false });

/**
 * Promise-based manager approval. Managers/owners approve themselves (resolves `undefined`, nothing shown);
 * everyone else gets the PIN sheet and resolves credentials, or `null` if they cancel. The server is
 * the judge: it re-checks the creds, so a wrong PIN simply fails the action.
 *
 *   const ap = await askApproval(); if (ap === null) return;   // cancelled
 *   mutate({ ..., approval: ap });
 */
export function askApproval(opts: { confirmSelf?: boolean } = {}): Promise<ApprovalCreds | null | undefined> {
  const r = role();
  // `confirmSelf` is for things only a manager may do (a custom discount): an owner just goes ahead, a manager re-enters their own PIN.
  if (r === 'owner' || (r && roleAtLeast(r, 'manager') && !opts.confirmSelf)) return Promise.resolve(undefined);
  return new Promise((resolve) => { approvalState.self = !!opts.confirmSelf; approvalState.open = true; approvalState.resolve = resolve; });
}
