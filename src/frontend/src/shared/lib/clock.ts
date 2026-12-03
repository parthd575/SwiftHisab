import { onScopeDispose, ref, type Ref } from 'vue';
import { t } from '../i18n/index.ts';

/** One shared ticking clock for every timer on screen (floor cards, KDS tickets). */
const now = ref(Date.now());
let users = 0;
let id: ReturnType<typeof setInterval> | undefined;

export function useNow(): Ref<number> {
  if (users++ === 0) id = setInterval(() => { now.value = Date.now(); }, 15_000);
  onScopeDispose(() => { if (--users === 0) clearInterval(id); });
  return now;
}

/** 45 -> "45 min", 503 -> "8h 23m", 19120 -> "13d 6h": long timers stay readable at a glance. */
export function formatAge(mins: number): string {
  if (mins < 60) return t('kds.min', { n: mins });
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h >= 24) { const d = Math.floor(h / 24), r = h % 24; return r ? t('time.dh', { d, h: r }) : t('time.d', { d }); }
  return m ? t('time.hm', { h, m }) : t('time.h', { h });
}

export const minutesSince = (iso: string | null | undefined, nowMs: number) => (iso ? Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 60_000)) : 0);
