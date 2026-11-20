import type { Directive } from 'vue';

/**
 * Roving focus for grids and lists: one Tab stop for the whole group, arrow keys move between items by screen position
 * (so it works for the table grid, two-column menu and kitchen columns alike). Usage: `v-roving="'[data-nav]'"`.
 */
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);
const centre = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };

/** Pick the next item in a direction; null when there is none (the caller keeps focus where it is). */
export function step<T extends HTMLElement>(from: T, list: T[], key: string): T | null {
  if (key === 'Home') return list[0] ?? null;
  if (key === 'End') return list.at(-1) ?? null;
  const a = centre(from), horizontal = key === 'ArrowLeft' || key === 'ArrowRight', sign = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
  let best: T | null = null, bestScore = Infinity;
  for (const o of list) {
    if (o === from) continue;
    const b = centre(o), main = sign * (horizontal ? b.x - a.x : b.y - a.y), cross = Math.abs(horizontal ? b.y - a.y : b.x - a.x);
    // Sideways stays on the same row; up/down must clear the current row before it counts.
    if (horizontal ? main <= 4 || cross > a.h * 0.5 : main < a.h * 0.4) continue;
    const score = main + 3 * cross;
    if (score < bestScore) { best = o; bestScore = score; }
  }
  if (best || !horizontal) return best;
  const i = list.indexOf(from); // end of a row: wrap to the neighbouring row like reading order
  return list[i + sign] ?? null;
}

export const vRoving: Directive<HTMLElement & { _off?: () => void }, string> = {
  mounted(el, { value: sel }) {
    const items = () => [...el.querySelectorAll<HTMLElement>(sel)].filter((i) => !i.hasAttribute('disabled') && i.getClientRects().length > 0);
    let cur: HTMLElement | undefined;
    const sync = () => { const l = items(); if (!cur || !l.includes(cur)) cur = l[0]; for (const i of l) i.tabIndex = i === cur ? 0 : -1; };
    const onFocusIn = (e: FocusEvent) => { const t = (e.target as HTMLElement).closest<HTMLElement>(sel); if (t && el.contains(t)) { cur = t; sync(); } };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!ARROWS.has(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
      const from = (e.target as HTMLElement).closest<HTMLElement>(sel);
      if (!from || !el.contains(from)) return;
      const next = step(from, items(), e.key);
      e.preventDefault();
      next?.focus();
      next?.scrollIntoView({ block: 'nearest' });
    };
    const mo = new MutationObserver(sync);
    mo.observe(el, { childList: true, subtree: true });
    el.addEventListener('focusin', onFocusIn); el.addEventListener('keydown', onKeyDown); sync();
    el._off = () => { mo.disconnect(); el.removeEventListener('focusin', onFocusIn); el.removeEventListener('keydown', onKeyDown); };
  },
  unmounted(el) { el._off?.(); },
};

/** Move focus into a group (e.g. "jump to ticket"). */
export function focusFirst(selector: string) { document.querySelector<HTMLElement>(selector)?.focus(); }
