/**
 * "Pull down to refresh" for touch screens. The browser's own version is switched off (app.css) and the installed app never had one.
 * A pull only counts when everything under the finger is already at the top, so it never fights with scrolling a list back up.
 */
export const PULL_TRIGGER = 72;
const MAX = 110, SLOP = 8;

function atTop(el: Element | null): boolean {
  if ((document.scrollingElement?.scrollTop ?? 0) > 0) return false;
  for (; el; el = el.parentElement) {
    if (el.scrollTop > 0) return false;
    if (el.matches('dialog, nav, input, textarea, select')) return false; // sheets, menus and fields keep their own gestures
  }
  return true;
}

export function watchPull(opts: { move: (distance: number) => void; release: (distance: number) => void; enabled?: () => boolean }): () => void {
  let start: { x: number; y: number } | null = null, distance = 0;
  const cancel = () => { start = null; if (distance) { distance = 0; opts.move(0); } };
  const down = (e: TouchEvent) => {
    cancel();
    const t = e.touches[0];
    if (e.touches.length === 1 && t && (opts.enabled?.() ?? true) && atTop(e.target as Element)) start = { x: t.clientX, y: t.clientY };
  };
  const move = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!start || !t) return;
    const dy = t.clientY - start.y, dx = Math.abs(t.clientX - start.x);
    if (e.touches.length > 1 || (!distance && (dy < -SLOP || dx > Math.max(SLOP, dy)))) { cancel(); return; } // scrolling up or swiping sideways
    if (!distance && dy < SLOP) return;
    distance = Math.max(0, Math.min(MAX, (dy - SLOP) / 2)); // half speed: it takes a deliberate pull
    opts.move(distance);
  };
  const up = () => { const d = distance; start = null; distance = 0; if (d) opts.release(d); };
  const passive = { passive: true } as const;
  addEventListener('touchstart', down, passive); addEventListener('touchmove', move, passive);
  addEventListener('touchend', up, passive); addEventListener('touchcancel', cancel, passive);
  return () => {
    removeEventListener('touchstart', down); removeEventListener('touchmove', move);
    removeEventListener('touchend', up); removeEventListener('touchcancel', cancel);
  };
}
