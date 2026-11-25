import { registerSW } from 'virtual:pwa-register';
import { outbox } from '../offline/outbox.ts';

const CHECK_EVERY_MS = 5 * 60 * 1000;

/**
 * Picks up new deployments without the user clearing anything. The service worker file is served `no-cache` (see public/_headers),
 * so a changed build is detected by a byte comparison; we ask for that check on a timer, whenever the tab is shown again or the
 * network returns. A waiting worker is activated, old caches are deleted, and the page reloads once onto the new build. Reload is deferred while a form field is being typed in, so nobody loses a half-entered quantity.
 */
export function watchForUpdates() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  let reg: ServiceWorkerRegistration | undefined;
  const check = () => { if (navigator.onLine) reg?.update().catch(() => {}); };
  const reload = () => {
    const a = document.activeElement;
    if (outbox.items.length) { setTimeout(reload, 30_000); return; } // never reload while sales are saved only on this device
    if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) { setTimeout(reload, 5000); return; }
    void updateSW(true); // activates the waiting worker, then reloads
  };
  const updateSW = registerSW({
    immediate: true,
    onRegisteredSW(_url, r) { reg = r; setInterval(check, CHECK_EVERY_MS); },
    onNeedRefresh: reload,
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('online', check);
}
