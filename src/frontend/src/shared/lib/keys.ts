/** Pure keyboard helpers (no DOM state), so they can be unit-tested. */

type KeyEvt = Pick<KeyboardEvent, 'key' | 'code' | 'altKey' | 'ctrlKey' | 'metaKey'>;

/**
 * Canonical combo for an event, e.g. "alt+1", "ctrl+enter", "/", "?".
 * With Alt we read the physical key (`code`): on a Mac, Option+1 produces "¡" and on Gujarati/Hindi layouts letters
 * are not Latin, but the physical key is always the same. Without Alt we read `key`, so "?" and "/" work on any layout.
 */
export function comboOf(e: KeyEvt): string {
  const mods = `${e.ctrlKey || e.metaKey ? 'ctrl+' : ''}${e.altKey ? 'alt+' : ''}`;
  const k = e.altKey ? e.code.replace(/^(Key|Digit|Numpad)/, '') : e.key;
  return mods + k.toLowerCase();
}

/** "+" / "-" / Delete on a focused row (menu item, ticket line). Handled keys are consumed so nothing else reacts. */
export function qtyKey(e: KeyboardEvent, h: { plus?: () => void; minus?: () => void; del?: () => void }) {
  const act = e.key === '+' || e.key === '=' ? h.plus : e.key === '-' ? h.minus : e.key === 'Delete' || e.key === 'Backspace' ? h.del : undefined;
  if (act) { e.preventDefault(); act(); }
}

export const isModified = (e: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey'>) => e.altKey || e.ctrlKey || e.metaKey;

/** True while the user is typing into a field: plain-key shortcuts must stay out of the way. */
export const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable="true"]');

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const NAMES: Record<string, string> = { escape: 'Esc', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', enter: 'Enter', delete: 'Del', ' ': 'Space' };

/** "alt+1" -> ["Alt", "1"] (["⌥", "1"] on a Mac), for rendering as <kbd> chips. */
export function keyTokens(combo: string): string[] {
  return combo.split(/\+(?=.)/).map((p) => (p === 'alt' ? (mac ? '⌥' : 'Alt') : p === 'ctrl' ? (mac ? '⌘' : 'Ctrl') : NAMES[p] ?? p.toUpperCase()));
}

/** Edit distance counting a swapped pair ("chia" -> "chai") as one mistake. */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
  }
  return d[a.length]![b.length]!;
}

const isSubsequence = (w: string, h: string) => { let i = 0; for (const c of h) if (c === w[i] && ++i === w.length) return true; return false; };

/** Lower is better, null = no match. Exact substring beats a typo, which beats an abbreviation ("pnr tikka" -> Paneer Tikka). */
function wordScore(w: string, hay: string, words: string[]): number | null {
  const at = hay.indexOf(w);
  if (at >= 0) return at === 0 ? 0 : hay[at - 1] === ' ' ? 1 : 10 + at;
  if (w.length < 3) return null; // too short to guess what was meant
  const allowed = w.length >= 6 ? 2 : 1;
  let best = Infinity;
  for (const h of words) { // a whole word beats merely the start of one (the start is for "still typing")
    const whole = editDistance(w, h), start = editDistance(w, h.slice(0, w.length));
    if (whole <= allowed) best = Math.min(best, whole * 5);
    if (start <= allowed) best = Math.min(best, start * 5 + 2);
  }
  if (best < Infinity) return 20 + best;
  return isSubsequence(w, hay.replace(/\s/g, '')) ? 40 : null;
}

/** Fuzzy filter + sort: every typed word must match (exactly, with a small typo, or as an abbreviation). Empty query keeps the original order. */
export function rank<T>(items: T[], query: string, text: (i: T) => string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  const scored: [number, number, T][] = [];
  items.forEach((item, n) => {
    const hay = text(item).toLowerCase(), hayWords = hay.split(/\s+/);
    let score = 0;
    for (const w of words) {
      const s = wordScore(w, hay, hayWords);
      if (s === null) return;
      score += s;
    }
    scored.push([score, n, item]);
  });
  return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((s) => s[2]);
}
