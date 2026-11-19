import { onScopeDispose, ref, type Ref } from 'vue';

/** One shared ticking clock for every timer on screen (floor cards, KDS tickets). */
const now = ref(Date.now());
let users = 0;
let id: ReturnType<typeof setInterval> | undefined;

export function useNow(): Ref<number> {
  if (users++ === 0) id = setInterval(() => { now.value = Date.now(); }, 15_000);
  onScopeDispose(() => { if (--users === 0) clearInterval(id); });
  return now;
}

export const minutesSince = (iso: string | null | undefined, nowMs: number) => (iso ? Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 60_000)) : 0);
