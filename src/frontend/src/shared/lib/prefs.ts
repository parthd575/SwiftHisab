import { ref } from 'vue';

/**
 * Per-device appearance: colour mode, accent theme and text size. Stored locally (a captain's phone and the
 * kitchen tablet can look different) and applied to <html> so CSS variables do the rest. index.html applies the same
 * values before first paint to avoid a flash.
 */
export type Mode = 'light' | 'dark' | 'system';
export type Accent = 'turmeric' | 'indigo' | 'emerald' | 'rose' | 'slate';
export type TextSize = 'sm' | 'md' | 'lg';
export const ACCENTS: { id: Accent; label: string; swatch: string }[] = [
  { id: 'turmeric', label: 'Turmeric', swatch: '#A16207' }, { id: 'indigo', label: 'Indigo', swatch: '#4F46E5' }, { id: 'emerald', label: 'Emerald', swatch: '#047857' },
  { id: 'rose', label: 'Rose', swatch: '#BE123C' }, { id: 'slate', label: 'Slate', swatch: '#334155' },
];
const SIZE_PX: Record<TextSize, number> = { sm: 15, md: 16, lg: 18 };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const media = matchMedia('(prefers-color-scheme: dark)');
const legacy = get('pos.theme') as 'light' | 'dark' | null; // older builds stored just light/dark
const mode = ref<Mode>((get('pos.themeMode') as Mode) || legacy || 'system');
const accent = ref<Accent>((get('pos.accent') as Accent) || 'turmeric');
const size = ref<TextSize>((get('pos.textSize') as TextSize) || 'md');
const dark = ref(false);

function apply() {
  dark.value = mode.value === 'dark' || (mode.value === 'system' && media.matches);
  const el = document.documentElement;
  el.dataset.theme = dark.value ? 'dark' : 'light';
  el.dataset.accent = accent.value;
  el.style.fontSize = `${SIZE_PX[size.value]}px`;
}
media.addEventListener('change', () => { if (mode.value === 'system') apply(); });
apply();

export function usePrefs() {
  return {
    mode, accent, size, dark,
    setMode: (m: Mode) => { mode.value = m; put('pos.themeMode', m); apply(); },
    setAccent: (a: Accent) => { accent.value = a; put('pos.accent', a); apply(); },
    setSize: (s: TextSize) => { size.value = s; put('pos.textSize', s); apply(); },
  };
}

/** Quick light/dark flip for toolbar buttons. */
export function useTheme() {
  const p = usePrefs();
  return { dark: p.dark, toggle: () => p.setMode(p.dark.value ? 'light' : 'dark') };
}
