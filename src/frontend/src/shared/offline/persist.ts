import { dehydrate, hydrate, type QueryClient } from '@tanstack/vue-query';
import { watch } from 'vue';
import { session } from '../lib/session.ts';
import { kv, requestPersistence } from './store.ts';

/** Bump when the shape of cached data changes: an old snapshot is then dropped instead of being fed to new code. */
const BUSTER = '1', KEY = 'query-cache';
interface Snapshot { buster: string; owner: string; savedAt: number; state: ReturnType<typeof dehydrate> }
const owner = () => session.me ? `${session.me.tenantSlug ?? ''}:${session.me.id}` : '';

/** Put the saved screens back before the first paint, so a reload with no connection still shows the shop's data. */
export async function restoreCache(qc: QueryClient) {
  const snap = await kv.get<Snapshot>(KEY);
  if (snap && snap.buster === BUSTER && snap.owner === owner() && owner()) hydrate(qc, snap.state);
}

export function startPersisting(qc: QueryClient) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const write = async () => {
    timer = undefined;
    if (!owner()) return;
    const state = dehydrate(qc, { shouldDehydrateQuery: (q) => q.state.status === 'success' && (q.queryKey[0] === 'o' || q.queryKey[0] === 't' || q.queryKey[0] === 'subscription') });
    await kv.set(KEY, { buster: BUSTER, owner: owner(), savedAt: Date.now(), state } satisfies Snapshot);
  };
  const soon = () => { timer ??= setTimeout(() => { void write(); }, 250); };
  qc.getQueryCache().subscribe(soon);
  addEventListener('pagehide', () => { void write(); });
  addEventListener('beforeunload', () => { void write(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void write(); });
  watch(() => session.me?.id, (id) => { if (!id) void kv.del(KEY); }); // signed out: the shop's data must not stay on a shared device
  void requestPersistence();
}
