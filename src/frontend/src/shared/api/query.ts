import { computed } from 'vue';
import { keepPreviousData, QueryClient, useQuery } from '@tanstack/vue-query';
import { ApiError, get } from './client.ts';
import { outletId } from '../lib/session.ts';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, retry: (n, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && n < 2 } },
});

/** Every outlet query is keyed ['o', outletId, resource, path], so `invalidate('orders')` refreshes all order views at once. */
export const outletKey = (resource: string, path?: string) => ['o', outletId(), resource, ...(path ? [path] : [])];
export const outletPath = (path: string) => `/outlets/${outletId()}${path}`;

interface Opts { live?: number; stale?: number; enabled?: () => boolean; /** Keep showing the previous result while a new key loads (filters), instead of a skeleton. */ keep?: boolean }

/**
 * `live` is the polling interval in ms (only while the tab is visible). It is the single seam
 * we replace with a WebSocket subscription once the backend pushes events.
 */
export function useOutletQuery<T>(path: () => string, opts: Opts = {}) {
  return useQuery<T, Error>({
    queryKey: computed(() => { const p = path(); return outletKey(p.split(/[/?]/).filter(Boolean)[0] ?? '', p); }),
    queryFn: () => get<T>(outletPath(path())),
    refetchInterval: opts.live, refetchIntervalInBackground: false,
    ...(opts.stale !== undefined ? { staleTime: opts.stale } : {}),
    ...(opts.keep ? { placeholderData: keepPreviousData } : {}),
    enabled: computed(() => !!outletId() && (opts.enabled?.() ?? true)),
  });
}
