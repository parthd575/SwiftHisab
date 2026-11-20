import { onBeforeUnmount, onMounted, ref, shallowReactive, type Component } from 'vue';
import type { Key } from '../i18n/index.ts';
import { comboOf, isModified, isTyping } from './keys.ts';

/**
 * One registry drives everything: the key handler, the "?" cheat-sheet and the key hints. Screens register what they
 * offer while mounted, so the cheat-sheet always lists exactly what works right now.
 */
export interface Shortcut {
  keys: string;            // "alt+1", "/", "ctrl+enter" (see keys.comboOf)
  label: Key; group: Key;
  run: (e: KeyboardEvent) => void;
  when?: () => boolean;    // role / state guard; false = inert and hidden from the cheat-sheet
  inDialog?: boolean;      // by default nothing fires behind an open sheet
}

const read = () => { try { return localStorage.getItem('pos.shortcuts') !== '0'; } catch { return true; } };
export const shortcutsOn = ref(read());
export function setShortcutsOn(v: boolean) { shortcutsOn.value = v; try { localStorage.setItem('pos.shortcuts', v ? '1' : '0'); } catch { /* private mode */ } }

export const paletteOpen = ref(false);
export const helpOpen = ref(false);

const registry = shallowReactive(new Set<Shortcut>());
export const activeShortcuts = () => [...registry].filter((s) => !s.when || s.when());

/** Register for the lifetime of the calling component. Later registrations (the page) win over earlier ones (the shell). */
export function useShortcuts(list: Shortcut[]) {
  onMounted(() => list.forEach((s) => registry.add(s)));
  onBeforeUnmount(() => list.forEach((s) => registry.delete(s)));
}

/** Esc leaves a full-screen task (order, payment, kitchen) for the floor. */
export function useBackKey(go: () => void, group: Key) { useShortcuts([{ keys: 'escape', label: 'sc.back', group, run: go }]); }

function onKey(e: KeyboardEvent) {
  if (!shortcutsOn.value || e.defaultPrevented || e.isComposing || e.repeat) return;
  // Plain keys never fire while typing; Alt/Ctrl combos do (a cashier mid-search can still jump screens).
  if (!isModified(e) && isTyping(e.target)) return;
  const combo = comboOf(e), dialog = !!document.querySelector('dialog[open]');
  const hit = [...registry].reverse().find((s) => s.keys === combo && (!dialog || s.inDialog) && (!s.when || s.when()));
  if (!hit) return;
  e.preventDefault();
  hit.run(e);
}
if (typeof window !== 'undefined') window.addEventListener('keydown', onKey);

/** Things the "/" palette can find and run. Screens contribute their own (tables, menu items...). */
export interface PaletteItem { id: string; label: string; group: Key; hint?: string; keywords?: string; icon?: Component; run: () => void }
const sources = shallowReactive(new Set<() => PaletteItem[]>());
export function usePaletteSource(fn: () => PaletteItem[]) {
  onMounted(() => sources.add(fn));
  onBeforeUnmount(() => sources.delete(fn));
}
export const paletteItems = () => [...sources].flatMap((s) => s());

/** Screen-reader announcement for actions that only change the screen (e.g. "Added Masala Chai"). */
export const announcement = ref('');
let flip = false;
export function announce(msg: string) { flip = !flip; announcement.value = msg + (flip ? '' : '​'); }
