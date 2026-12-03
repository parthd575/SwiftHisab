import { computed } from 'vue';
import { keepPreviousData, QueryClient, useQuery } from '@tanstack/vue-query';
import { ApiError, get } from './client.ts';
import { outletId, session } from '../lib/session.ts';
import { net } from '../offline/state.ts';
import { pendingCount } from '../offline/outbox.ts';

export const queryClient = new QueryClient({
  // A POS must keep working with no connection: queries show what is saved on the device (kept 16 days), and writes always run so they can be queued.
  defaultOptions: { mutations: { networkMode: 'always' }, queries: { networkMode: 'offlineFirst', gcTime: 16 * 86_400_000, staleTime: 5_000, retry: (n, e) => !(e instanceof ApiError && (e.status === 0 || (e.status >= 400 && e.status < 500))) && n < 2 } },
});

/** Every outlet query is keyed ['o', outletId, resource, path], so `invalidate('orders')` refreshes all order views at once. */
export const outletKey = (resource: string, path?: string) => ['o', outletId(), resource, ...(path ? [path] : [])];
export const outletPath = (path: string) => `/outlets/${outletId()}${path}`;

interface Opts<T> { live?: number; stale?: number; enabled?: () => boolean; /** Wraps the request, e.g. to ignore an answer that local writes have overtaken. */ read?: (load: () => Promise<T>) => Promise<T>; /** Keep showing the previous result while a new key loads (filters), instead of a skeleton. */ keep?: boolean }

/**
 * `live` is the polling interval in ms (only while the tab is visible). It is the single seam
 * we replace with a WebSocket subscription once the backend pushes events.
 */
export function useOutletQuery<T>(path: () => string, opts: Opts<T> = {}) {
  return useQuery<T, Error>({
    queryKey: computed(() => { const p = path(); return outletKey(p.split(/[/?]/).filter(Boolean)[0] ?? '', p); }),
    queryFn: () => { const load = () => get<T>(outletPath(path())); return opts.read ? opts.read(load) : load(); },
    // No polling while offline, or while unsent writes are waiting (a fetch now would show the server's older copy over the cashier's work).
    refetchInterval: opts.live ? () => (net.online && !pendingCount.value ? opts.live! : false) : false, refetchIntervalInBackground: false,
    ...(opts.stale !== undefined ? { staleTime: opts.stale } : {}),
    ...(opts.keep ? { placeholderData: keepPreviousData } : {}),
    // No business session (e.g. on the platform-admin screens): a leftover saved outlet id must not fire unauthenticated requests.
    enabled: computed(() => !!session.accessToken && !!outletId() && (opts.enabled?.() ?? true)),
  });
}
