import type { QueryClient } from '@tanstack/vue-query';
import type { BusinessType } from '@pos/shared';
import { get } from '../api/client.ts';
import { outletKey, outletPath } from '../api/query.ts';
import { outletId, session } from '../lib/session.ts';

/** Everything a counter needs to keep selling with no connection. Each entry uses the same key a screen uses, so screens find it in the saved cache. */
const COMMON = [
  '', '/menu', '/items', '/categories', '/orders', '/customers',
  '/vendors', '/purchase-orders', '/reports/catalog', '/reports/daily-close', '/documents',
];
/** Only the screens a business type has: a kirana never opens the floor plan or the kitchen, a restaurant never opens job cards. */
const BY_TYPE: Record<BusinessType, string[]> = {
  restaurant: ['/modifier-groups', '/stations', '/kots?status=pending,preparing', '/tables', '/floors'],
  kirana: ['/stock', '/stock?low=true'],
  garage: ['/stock', '/stock?low=true', '/vehicles', '/jobs'],
};
const seg = (p: string) => p.split(/[/?]/).filter(Boolean)[0] ?? '';

export async function prefetchPack(qc: QueryClient) {
  if (!outletId() || !session.me) return;
  const fetchPath = (p: string) => qc.prefetchQuery({ queryKey: outletKey(seg(p), p), queryFn: () => get(outletPath(p)), staleTime: 60_000 });
  await Promise.allSettled([
    ...[...COMMON, ...(BY_TYPE[session.me.businessType] ?? [])].map(fetchPath), // a role without access to one of them just skips it
    qc.prefetchQuery({ queryKey: ['t', 'users'], queryFn: () => get('/users'), staleTime: 60_000 }),
    qc.prefetchQuery({ queryKey: ['subscription'], queryFn: () => get('/subscription'), staleTime: 10 * 60_000 }),
  ]);
  // Held bills and active bills must open and settle offline too, so each active order's detail and bill are kept.
  const cached = qc.getQueryData<{ id: string; status: string }[]>(outletKey('orders', '/orders'));
  const active = (Array.isArray(cached) ? cached : []).filter((o) => o.status === 'open' || o.status === 'billed').slice(0, 30);
  await Promise.allSettled(active.flatMap((o) => [fetchPath(`/orders/${o.id}`), fetchPath(`/orders/${o.id}/bill`)]));
}
