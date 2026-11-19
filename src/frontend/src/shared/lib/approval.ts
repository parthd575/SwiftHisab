import { reactive } from 'vue';
import { roleAtLeast } from '@pos/shared';
import { role } from './session.ts';

export interface ApprovalCreds { staffCode: string; pin: string }
export const approvalState = reactive<{ open: boolean; resolve?: (v: ApprovalCreds | null) => void }>({ open: false });

/**
 * Promise-based manager approval. Managers/owners approve themselves (resolves `undefined`, nothing shown);
 * everyone else gets the PIN sheet and resolves credentials, or `null` if they cancel. The server is
 * the judge: it re-checks the creds, so a wrong PIN simply fails the action.
 *
 *   const ap = await askApproval(); if (ap === null) return;   // cancelled
 *   mutate({ ..., approval: ap });
 */
export function askApproval(): Promise<ApprovalCreds | null | undefined> {
  const r = role();
  if (r && roleAtLeast(r, 'manager')) return Promise.resolve(undefined);
  return new Promise((resolve) => { approvalState.open = true; approvalState.resolve = resolve; });
}
