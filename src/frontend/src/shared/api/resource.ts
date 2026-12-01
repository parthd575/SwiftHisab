import { computed } from 'vue';
import { useQuery, type QueryClient } from '@tanstack/vue-query';
import { uuidv7 } from '@pos/shared';
import { api, get } from './client.ts';
import { useAction } from './action.ts';
import { outletKey, outletPath, useOutletQuery } from './query.ts';

/**
 * One CRUD helper for every management list (floors, tables, stations, categories, items, groups, staff).
 * Saves and removals refresh the list plus the cached `menu`/`tables`, which other screens read from.
 * `scope: 'tenant'` is for resources that live above the outlet (staff).
 */
export function useResource<T extends { id: string }>(path: string, scope: 'outlet' | 'tenant' = 'outlet') {
  const root = path.split('/').filter(Boolean)[0]!;
  const tenant = scope === 'tenant';
  const listKey = () => (tenant ? ['t', root] : outletKey(root, path));
  const list = tenant
    ? useQuery<T[], Error>({ queryKey: ['t', root], queryFn: () => get<T[]>(path), staleTime: 5_000 })
    : useOutletQuery<T[]>(() => path);
  const url = (id?: string) => (tenant ? `${path}${id ? `/${id}` : ''}` : outletPath(`${path}${id ? `/${id}` : ''}`));
  const invalidate = () => (tenant ? [['t', root]] : [outletKey(root), outletKey('menu'), outletKey('tables')]);
  const edit = (c: QueryClient, fn: (rows: T[]) => T[]) => {
    const k = listKey(), prev = c.getQueryData<T[]>(k);
    if (prev) c.setQueryData<T[]>(k, fn(prev));
    return () => c.setQueryData(k, prev);
  };

  const saveAct = useAction((i: { id?: string; newId?: string; body: object }, key) => {
    if (i.id) return api<T>('PATCH', url(i.id), { body: i.body, key }).then((r) => (r && typeof r === 'object' && 'id' in r ? r : ({ id: i.id, ...i.body } as unknown as T)));
    const id = i.newId ?? uuidv7();
    return api<T>('POST', url(), { body: { id, ...i.body }, key }).then((r) => (r && typeof r === 'object' && 'id' in r ? r : ({ id, ...i.body } as unknown as T)));
  }, {
    optimistic: (c, i) => edit(c, (rows) => {
      if (i.id) return rows.map((r) => (r.id === i.id ? { ...r, ...i.body } : r));
      const id = i.newId ?? uuidv7();
      return [{ id, ...i.body } as unknown as T, ...rows];
    }),
    invalidate,
  });
  const save = {
    ...saveAct,
    mutate: (i: { id?: string; body: object }, opts?: Parameters<typeof saveAct.mutate>[1]) =>
      saveAct.mutate(i.id ? i : { ...i, newId: uuidv7() }, opts),
  };
  const remove = useAction((id: string, key) => api('DELETE', url(id), { key }), {
    optimistic: (c, id) => edit(c, (rows) => rows.filter((r) => r.id !== id)),
    invalidate,
  });
  return { list, items: computed(() => list.data.value ?? []), save, remove };
}
