import type { QueryClient } from '@tanstack/vue-query';
import { get } from '../api/client.ts';
import { outletKey, outletPath } from '../api/query.ts';
import { outletId, session } from '../lib/session.ts';

/** Everything a counter needs to keep selling with no connection. Each entry uses the same key a screen uses, so screens find it in the saved cache. */
const PACK = ['', '/menu', '/orders', '/customers', '/stock', '/stations', '/vendors', '/vehicles', '/jobs', '/tables', '/floors'];
const seg = (p: string) => p.split(/[/?]/).filter(Boolean)[0] ?? '';

export async function prefetchPack(qc: QueryClient) {
  if (!outletId() || !session.me) return;
  const fetchPath = (p: string) => qc.prefetchQuery({ queryKey: outletKey(seg(p), p), queryFn: () => get(outletPath(p)), staleTime: 60_000 });
  await Promise.allSettled(PACK.map(fetchPath)); // a role without access to one of them just skips it
  // Held bills must open offline too, so each open order's detail is kept as well.
  const cached = qc.getQueryData<{ id: string; status: string }[]>(outletKey('orders', '/orders'));
  const open = Array.isArray(cached) ? cached : [];
  await Promise.allSettled(open.filter((o) => o.status === 'open').slice(0, 30).map((o) => fetchPath(`/orders/${o.id}`)));
}
