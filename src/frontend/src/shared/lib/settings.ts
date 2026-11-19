import { computed } from 'vue';
import { mergeSettings } from '@pos/shared';
import { useOutletQuery } from '../api/query.ts';
import type { Outlet } from '../api/types.ts';

/** The outlet record plus its merged preferences. Every screen that honours a setting reads it from here (one cached query). */
export function useOutletRecord() {
  const q = useOutletQuery<Outlet>(() => '', { stale: 60_000 });
  return { q, outlet: computed(() => q.data.value), settings: computed(() => mergeSettings(q.data.value?.settings)) };
}
