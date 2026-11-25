import { useMutation, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/vue-query';
import { uuidv7 } from '@pos/shared';
import { ApiError } from './client.ts';
import { t, type Key } from '../i18n/index.ts';
import { toast } from '../lib/toast.ts';
import { net } from '../offline/state.ts';

export const errorMessage = (e: unknown): string => {
  if (!(e instanceof ApiError)) return t('err.generic');
  const k = `err.${e.code}` as Key;
  const msg = t(k);
  return msg === k ? e.message : msg; // unmapped codes fall back to the server's own plain-language detail
};

interface ActionOptions<I, O> {
  /** Queries to refetch afterwards (server stays the source of truth). */
  invalidate?: (input: I, out: O | undefined) => QueryKey[];
  /** Apply an optimistic cache edit; return a rollback. */
  optimistic?: (qc: QueryClient, input: I) => () => void;
  onSuccess?: (out: O, input: I) => void;
  silent?: boolean;
}

/**
 * The one way the UI writes. Every call gets a fresh Idempotency-Key (so a retry can never double-apply),
 * optional optimistic cache edit with rollback, error toast in plain language, and cache invalidation.
 * Offline: a queueable write is saved to the outbox by the API client and counts as done, so the optimistic edit stays.
 */
export function useAction<I, O = unknown>(run: (input: I, key: string) => Promise<O>, opts: ActionOptions<I, O> = {}) {
  const qc = useQueryClient();
  return useMutation<O, unknown, I, { rollback?: () => void }>({
    mutationFn: (input) => run(input, uuidv7()),
    onMutate: async (input) => ({ rollback: opts.optimistic?.(qc, input) }),
    onError: (e, _i, ctx) => { ctx?.rollback?.(); if (!opts.silent) toast(errorMessage(e), 'error'); },
    onSuccess: (out, input) => opts.onSuccess?.(out, input),
    onSettled: (out, _e, input) => { if (!net.online) return; /* the sync engine refreshes everything once the queue has been sent */ for (const k of opts.invalidate?.(input, out) ?? []) qc.invalidateQueries({ queryKey: k }); },
  });
}
