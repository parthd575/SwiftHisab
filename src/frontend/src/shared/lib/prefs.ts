import { nextTick, ref } from 'vue';

/**
 * Per-device appearance: colour mode, accent theme and text size. Stored locally (a captain's phone and the
 * kitchen tablet can look different) and applied to <html> so CSS variables do the rest. index.html applies the same
 * values before first paint to avoid a flash.
 */
export type Mode = 'auto' | 'light' | 'dark' | 'system';
export type Accent = 'turmeric' | 'indigo' | 'emerald' | 'rose' | 'slate';
export type TextSize = 'sm' | 'md' | 'lg';
export const ACCENTS: { id: Accent; label: string; swatch: string }[] = [
  { id: 'turmeric', label: 'Turmeric', swatch: '#FFC22E' }, { id: 'indigo', label: 'Indigo', swatch: '#4F46E5' }, { id: 'emerald', label: 'Emerald', swatch: '#047857' },
  { id: 'rose', label: 'Rose', swatch: '#BE123C' }, { id: 'slate', label: 'Slate', swatch: '#334155' },
];
const SIZE_PX: Record<TextSize, number> = { sm: 15, md: 16, lg: 18 };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const media = matchMedia('(prefers-color-scheme: dark)');
const legacy = get('pos.theme') as 'light' | 'dark' | null; // older builds stored just light/dark
const mode = ref<Mode>((get('pos.themeMode') as Mode) || legacy || 'auto');
const accent = ref<Accent>((get('pos.accent') as Accent) || 'turmeric');
const size = ref<TextSize>((get('pos.textSize') as TextSize) || 'md');
const dark = ref(false);

/** Auto: light by day, dark from 7 pm to 7 am by this device's clock (index.html has the same hours). */
const atNight = (h = new Date().getHours()) => h < 7 || h >= 19;
const wantsDark = () => mode.value === 'dark' || (mode.value === 'auto' && atNight()) || (mode.value === 'system' && media.matches);

function apply() {
  dark.value = wantsDark();
  const el = document.documentElement;
  el.dataset.theme = dark.value ? 'dark' : 'light';
  el.dataset.accent = accent.value;
  // The phone's status bar takes the page colour, whatever the accent tints it to.
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(el).getPropertyValue('--canvas').trim());
  el.style.fontSize = `${SIZE_PX[size.value]}px`;
}

// The new theme spreads from whatever was pressed. A press older than this is unrelated (keyboard, the phone switching at sunset).
let pressed: { x: number; y: number; at: number } | null = null;
addEventListener('click', (e) => {
  const r = (e.target as Element | null)?.closest?.('button')?.getBoundingClientRect();
  pressed = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, at: performance.now() } : null;
}, { capture: true, passive: true });

/** Switches light/dark with one soft sweep (see "Theme switch" in app.css), so a bright screen never flashes at tired eyes. */
async function applySmoothly() {
  const toDark = wantsDark();
  const el = document.documentElement;
  if (toDark === dark.value || !document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
  const from = pressed && performance.now() - pressed.at < 500 ? pressed : { x: innerWidth / 2, y: innerHeight / 2 };
  el.style.setProperty('--from-x', `${from.x}px`); el.style.setProperty('--from-y', `${from.y}px`);
  el.classList.add('theme-switch');
  const sweep = document.startViewTransition(async () => { apply(); await nextTick(); });
  current = sweep;
  sweep.ready.catch(() => {}); // skipped by a quicker second press
  // A second press mid-sweep starts a new one; only the latest may clean up.
  await sweep.finished.catch(() => {});
  if (current === sweep) el.classList.remove('theme-switch');
}
let current: ViewTransition | null = null;
media.addEventListener('change', () => { if (mode.value === 'system') applySmoothly(); });
// The screen is open all day: at 7 it changes by itself, but never under someone's hands.
let touched = 0;
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { touched = Date.now(); }, { capture: true, passive: true });
setInterval(() => { if (mode.value === 'auto' && wantsDark() !== dark.value && Date.now() - touched > 30_000) applySmoothly(); }, 15_000);
apply();

export function usePrefs() {
  return {
    mode, accent, size, dark,
    setMode: (m: Mode) => { mode.value = m; put('pos.themeMode', m); applySmoothly(); },
    setAccent: (a: Accent) => { accent.value = a; put('pos.accent', a); apply(); },
    setSize: (s: TextSize) => { size.value = s; put('pos.textSize', s); apply(); },
  };
}

/** Desktop menu at the side: a slim rail, or opened wide. Remembered on this device. */
export const menuOpen = ref(get('pos.menu') === 'open');
export function toggleMenu() { menuOpen.value = !menuOpen.value; put('pos.menu', menuOpen.value ? 'open' : 'closed'); }

/** Quick light/dark flip for toolbar buttons. */
export function useTheme() {
  const p = usePrefs();
  return { dark: p.dark, toggle: () => p.setMode(p.dark.value ? 'light' : 'dark') };
}
