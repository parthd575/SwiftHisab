import { registerSW } from 'virtual:pwa-register';
import { pendingCount } from '../offline/outbox.ts';

const CHECK_EVERY_MS = 5 * 60 * 1000;
const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : undefined;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

let reloading = false;
function reload() { if (!reloading) { reloading = true; location.reload(); } }

/**
 * An automatic reload must not cost anyone work: not while changes are still being sent, a sheet is open, or a field has text in it.
 * An empty field does not count (the sell screen keeps its search box focused all day), nor do changes the server refused (they are stored and stay listed).
 */
const inUse = () => {
  const a = document.activeElement;
  return pendingCount.value > 0 || !!document.querySelector('dialog[open]')
    || ((a instanceof HTMLTextAreaElement || (a instanceof HTMLInputElement && !['checkbox', 'radio'].includes(a.type))) && a.value !== '');
};
const whenFree = async (run: () => void) => { while (inUse()) await wait(5000); run(); };

/**
 * Picks up new deployments without the user clearing anything. The service worker file is served `no-cache` (see public/_headers), so a changed
 * build is found by a byte comparison: on a timer, when the app is shown again, and when the network returns. The new worker is then switched on,
 * and any page that was running under an older one reloads onto the new build.
 */
export function watchForUpdates() {
  // A page can outlive its own build: a screen it has not opened yet is then gone from the server. Reload, but never in a loop.
  addEventListener('vite:preloadError', (e) => {
    const last = Number(sessionStorage.getItem('pos.chunkReload') ?? 0);
    if (!navigator.onLine || Date.now() - last < 60_000) return;
    sessionStorage.setItem('pos.chunkReload', String(Date.now()));
    e.preventDefault(); reload();
  });
  if (import.meta.env.DEV || !sw) return;
  // The very first worker taking over a fresh visit is not an update; every later change is, including one another tab switched on.
  let controlled = !!sw.controller;
  sw.addEventListener('controllerchange', () => { if (controlled) void whenFree(reload); controlled = true; });

  let reg: ServiceWorkerRegistration | undefined;
  const check = () => { if (navigator.onLine) reg?.update().catch(() => {}); };
  const activate = registerSW({
    immediate: true,
    onRegisteredSW(_url, r) { reg = r; setInterval(check, CHECK_EVERY_MS); },
    onNeedRefresh: () => { void whenFree(() => { void activate(); }); },
    onNeedReload: () => {}, // the listener above reloads; the library's own rule misses pages opened on a first visit
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  addEventListener('pageshow', check);
  addEventListener('online', check);
}

const reached = (w: ServiceWorker, states: ServiceWorkerState[]) => new Promise<void>((done) => {
  const look = () => { if (states.includes(w.state)) done(); };
  w.addEventListener('statechange', look); look();
});
async function switchToNewest() {
  const reg = await sw?.getRegistration();
  await reg?.update();
  const next = reg?.installing ?? reg?.waiting;
  if (!next) return;
  await reached(next, ['installed', 'activated', 'redundant']);
  next.postMessage({ type: 'SKIP_WAITING' });
  await reached(next, ['activated', 'redundant']);
}

/** Hard refresh, asked for by the user: fetch the newest version of the app if there is one, then load the page again. On a very slow line it reloads anyway; the update follows by itself. */
export async function loadLatest() {
  await Promise.race([switchToNewest().catch(() => {}), wait(25_000)]);
  reload();
}
