import { computed, ref, watch } from 'vue';
import { addDays, localDate } from './dates.ts';
import { useOutletRecord } from './settings.ts';
import { t } from '../i18n/index.ts';

export type Preset = 'today' | 'yesterday' | '7' | '30' | 'month' | 'last' | 'custom';
const ALL: Preset[] = ['today', 'yesterday', '7', '30', 'month', 'last', 'custom'];

/**
 * Date-range picker state shared by Reports and History: a remembered preset, an optional custom range,
 * and the resulting from/to worked out in the outlet's own time zone (never the device's).
 */
export function useDateRange(storageKey: string, fallback: Preset = '7', allowed: Preset[] = ALL) {
  const { outlet } = useOutletRecord();
  const stored = (() => { try { return localStorage.getItem(storageKey) as Preset | null; } catch { return null; } })();
  const preset = ref<Preset>(stored && allowed.includes(stored) ? stored : fallback);
  watch(preset, (p) => { try { localStorage.setItem(storageKey, p); } catch { /* private mode: fine */ } });
  const custom = ref({ from: '', to: '' });
  const PRESETS = computed(() => allowed.map((p) => ({ value: p, label: t(`rep.r.${p}` as never) })));
  const range = computed(() => {
    const tz = outlet.value?.timezone; if (!tz) return null;
    const today = localDate(Date.now(), tz), first = `${today.slice(0, 8)}01`;
    switch (preset.value) {
      case 'today': return { from: today, to: today };
      case 'yesterday': return { from: addDays(today, -1), to: addDays(today, -1) };
      case '7': return { from: addDays(today, -6), to: today };
      case '30': return { from: addDays(today, -29), to: today };
      case 'month': return { from: first, to: today };
      case 'last': { const end = addDays(first, -1); return { from: `${end.slice(0, 8)}01`, to: end }; }
      default: return custom.value.from && custom.value.to && custom.value.from <= custom.value.to ? { ...custom.value } : null;
    }
  });
  return { preset, custom, range, PRESETS };
}
