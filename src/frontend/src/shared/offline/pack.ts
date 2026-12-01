import type { QueryClient } from '@tanstack/vue-query';
import { get } from '../api/client.ts';
import { outletKey, outletPath } from '../api/query.ts';
import { outletId, session } from '../lib/session.ts';

/** Everything a counter needs to keep selling with no connection. Each entry uses the same key a screen uses, so screens find it in the saved cache. */
const PACK = [
  '', '/menu', '/items', '/categories', '/modifier-groups', '/orders', '/customers',
  '/stock', '/stock?low=true', '/stations', '/kots?status=pending,preparing',
  '/vendors', '/purchase-orders', '/vehicles', '/jobs', '/tables', '/floors',
  '/reports/catalog', '/reports/daily-close', '/documents',
];
const seg = (p: string) => p.split(/[/?]/).filter(Boolean)[0] ?? '';

export async function prefetchPack(qc: QueryClient) {
  if (!outletId() || !session.me) return;
  const fetchPath = (p: string) => qc.prefetchQuery({ queryKey: outletKey(seg(p), p), queryFn: () => get(outletPath(p)), staleTime: 60_000 });
  await Promise.allSettled([
    ...PACK.map(fetchPath), // a role without access to one of them just skips it
    qc.prefetchQuery({ queryKey: ['t', 'users'], queryFn: () => get('/users'), staleTime: 60_000 }),
    qc.prefetchQuery({ queryKey: ['subscription'], queryFn: () => get('/subscription'), staleTime: 10 * 60_000 }),
  ]);
  // Held bills and active bills must open and settle offline too, so each active order's detail and bill are kept.
  const cached = qc.getQueryData<{ id: string; status: string }[]>(outletKey('orders', '/orders'));
  const active = (Array.isArray(cached) ? cached : []).filter((o) => o.status === 'open' || o.status === 'billed').slice(0, 30);
  await Promise.allSettled(active.flatMap((o) => [fetchPath(`/orders/${o.id}`), fetchPath(`/orders/${o.id}/bill`)]));
}
