import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { api, get } from './client.ts';
import { useAction } from './action.ts';
import { outletKey, outletPath, useOutletQuery } from './query.ts';

/**
 * One CRUD helper for every management list (floors, tables, stations, categories, items, groups, staff).
 * Saves and removals refresh the list plus the cached `menu`/`tables`, which other screens read from.
 * `scope: 'tenant'` is for resources that live above the outlet (staff).
 */
export function useResource<T>(path: string, scope: 'outlet' | 'tenant' = 'outlet') {
  const root = path.split('/').filter(Boolean)[0]!;
  const tenant = scope === 'tenant';
  const list = tenant
    ? useQuery<T[], Error>({ queryKey: ['t', root], queryFn: () => get<T[]>(path), staleTime: 5_000 })
    : useOutletQuery<T[]>(() => path);
  const url = (id?: string) => (tenant ? `${path}${id ? `/${id}` : ''}` : outletPath(`${path}${id ? `/${id}` : ''}`));
  const invalidate = () => (tenant ? [['t', root]] : [outletKey(root), outletKey('menu'), outletKey('tables')]);

  const save = useAction((i: { id?: string; body: object }, key) =>
    i.id ? api<T>('PATCH', url(i.id), { body: i.body, key }) : api<T>('POST', url(), { body: i.body, key }), { invalidate });
  const remove = useAction((id: string, key) => api('DELETE', url(id), { key }), { invalidate });
  return { list, items: computed(() => list.data.value ?? []), save, remove };
}
