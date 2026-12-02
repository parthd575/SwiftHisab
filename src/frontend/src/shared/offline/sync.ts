import { watch } from 'vue';
import type { QueryClient } from '@tanstack/vue-query';
import { api, ApiError, BASE } from '../api/client.ts';
import { isAuthed, outletId, session } from '../lib/session.ts';
import { net } from './state.ts';
import { loadOutbox, outbox, pendingCount, remove, save } from './outbox.ts';
import { prefetchPack } from './pack.ts';

const PROBE_MS = 4_000, POLL_OFFLINE_MS = 10_000, POLL_PENDING_MS = 15_000, PACK_EVERY_MS = 30 * 60_000;
let backoff = 0, retryAt = 0, running: Promise<void> | null = null, packAt = 0;

/** `navigator.onLine` only knows the Wi-Fi is on. Ask the API itself: a captive portal or a dead tunnel must count as offline. */
export async function probe(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/health`, { cache: 'no-store', signal: AbortSignal.timeout(PROBE_MS) });
    const ok = res.ok && (res.headers.get('content-type') ?? '').includes('json');
    net.online = ok; return ok;
  } catch { net.online = false; return false; }
}

/**
 * Send the queue in the order things happened. One at a time: the order of an order's lines matters, and a single device sends little.
 * Safe to call any time and any number of times: it joins a run already in progress.
 */
export function syncNow(qc: QueryClient): Promise<void> {
  running ??= run(qc).finally(() => { running = null; net.syncing = false; });
  return running;
}

async function run(qc: QueryClient) {
  if (!isAuthed() || Date.now() < retryAt) return;
  net.syncing = true;
  let sent = 0, refused = 0;
  for (const item of [...outbox.items]) {
    if (item.status !== 'pending') continue;
    try {
      await api(item.method, item.path, { body: item.body, key: item.key, replay: true });
      await remove(item.seq); sent++; backoff = 0;
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.status === 0 || e.code === 'session_expired' || e.status === 429 || e.status >= 500) {
        // Not the write's fault: keep it, wait, try again later (backing off up to a minute).
        backoff = Math.min(backoff ? backoff * 2 : 2_000, 60_000); retryAt = Date.now() + backoff;
        item.attempts++; await save(item); return;
      }
      // The server understood and refused (e.g. the product was deleted meanwhile). Never dropped silently: it waits on the "Needs attention" list.
      item.status = 'failed'; item.error = e.message; item.attempts++; await save(item); refused++;
    }
  }
  if (pendingCount.value === 0) {
    net.lastSyncAt = Date.now();
    // The server is now the truth again: refresh what the screens show. Also after a refusal: the refused write's optimistic copy
    // (e.g. a customer whose phone already exists) would otherwise stay on screen, and in the saved cache, until something else refetched.
    if (sent || refused) await qc.invalidateQueries();
    if (Date.now() - packAt > PACK_EVERY_MS) { packAt = Date.now(); await prefetchPack(qc); }
  }
}

/** Starts watching the connection for the lifetime of the page. */
export async function startSync(qc: QueryClient) {
  await loadOutbox();
  if (typeof navigator !== 'undefined' && !navigator.onLine) net.online = false;
  const tick = async () => {
    if (!isAuthed() || document.visibilityState === 'hidden') return;
    if (!net.online) await probe();
    if (net.online) await syncNow(qc);
  };
  watch([() => session.me?.id, outletId], ([id]) => { if (id) { packAt = 0; void tick(); } });
  addEventListener('online', () => { void tick(); });
  addEventListener('offline', () => { net.online = false; });
  document.addEventListener('visibilitychange', () => { void tick(); });
  const loop = () => setTimeout(async () => { await tick(); loop(); }, net.online ? (pendingCount.value ? POLL_PENDING_MS : PACK_EVERY_MS / 6) : POLL_OFFLINE_MS + Math.random() * 2_000);
  loop();
  void tick();
}
