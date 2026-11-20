import { ref } from 'vue';
import type { Names } from '../api/types.ts';
import { en } from './en.ts';
import { gu } from './gu.ts';
import { hi } from './hi.ts';

export type Key = keyof typeof en;
export type Lang = 'en' | 'gu' | 'hi';
const dict: Record<Lang, Partial<Record<Key, string>>> = { en, gu, hi };

export const lang = ref<Lang>((localStorage.getItem('pos.lang') as Lang) || 'en');
export function setLang(l: Lang) { lang.value = l; localStorage.setItem('pos.lang', l); document.documentElement.lang = l; }

/** Missing translations fall back to English, never to a raw key. */
export function t(key: Key, params?: Record<string, string | number>): string {
  const s = dict[lang.value][key] ?? en[key] ?? key;
  return params ? s.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? '')) : s;
}

/** Menu/category/modifier names carry per-language overrides; fall back to the base name. */
/** Every spelling of a name (base + all languages), for searching across languages. */
export const allNames = (e: { name: string; names?: Names }) => [e.name, ...Object.values(e.names ?? {})].join(' ');

export const localName = (e: { name: string; names?: Names }) => e.names?.[lang.value] || e.name;
