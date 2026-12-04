<script setup lang="ts">
import { computed, ref } from 'vue';
import { Pencil, Plus } from 'lucide-vue-next';
import { formatMoney } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Switch from '../../shared/ui/Switch.vue';
import VegMark from '../../shared/ui/VegMark.vue';
import ItemSheet from './ItemSheet.vue';
import GroupSheet from './GroupSheet.vue';
import NameSheet from './NameSheet.vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath } from '../../shared/api/query.ts';
import { useResource } from '../../shared/api/resource.ts';
import type { Category, ItemRow, ModifierGroup, Station } from '../../shared/api/types.ts';
import { allNames, localName, t, type Key } from '../../shared/i18n/index.ts';
import { toast } from '../../shared/lib/toast.ts';
import { rank } from '../../shared/lib/keys.ts';
import Kbd from '../../shared/ui/Kbd.vue';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import { useOpenLink } from '../../shared/lib/openLink.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { diffModifiers, type ModRow } from './diff.ts';

const { outlet } = useOutletRecord();
const tab = ref<'items' | 'choices'>('items');
const cat = ref('all');
const q = ref('');
const items = useResource<ItemRow>('/items');
const cats = useResource<Category>('/categories');
const groups = useResource<ModifierGroup>('/modifier-groups');
const stations = useResource<Station>('/stations');

const editing = ref<{ item: ItemRow | null } | null>(null);
const editingGroup = ref<{ group: ModifierGroup | null } | null>(null);
const editingCat = ref<{ cat: Category | null } | null>(null);

const categoryName = (id: string | null) => cats.items.value.find((c) => c.id === id)?.name ?? '';
const shown = computed(() => rank(items.items.value.filter((i) => cat.value === 'all' || i.categoryId === cat.value), q.value, allNames));
const done = (fn?: () => void) => ({ onSuccess: () => { toast(t('mg.saved')); fn?.(); } });

// 86'ing is the most frequent edit during service, so it lives on the row itself and flips instantly.
const toggle = useAction((i: { id: string; isAvailable: boolean }, key) => api('PATCH', outletPath(`/items/${i.id}/availability`), { body: { isAvailable: i.isAvailable }, key }), {
  optimistic: (qc, i) => {
    const k = outletKey('items', '/items'); const prev = qc.getQueryData<ItemRow[]>(k);
    qc.setQueryData<ItemRow[]>(k, (prev ?? []).map((x) => (x.id === i.id ? { ...x, isAvailable: i.isAvailable } : x)));
    return () => qc.setQueryData(k, prev);
  },
  invalidate: () => [outletKey('items'), outletKey('menu')],
});

// A group edit is several API calls (group, then each changed choice); do them in order as one action.
const applyGroup = useAction(async (i: { group: ModifierGroup | null; v: { name: string; kind: string; minSelect: number; maxSelect: number; rows: ModRow[] } }, key) => {
  const { name, kind, minSelect, maxSelect, rows } = i.v;
  if (!i.group) {
    return api('POST', outletPath('/modifier-groups'), { key, body: { name, kind, minSelect, maxSelect, modifiers: diffModifiers([], rows).create } });
  }
  const d = diffModifiers(i.group.modifiers, rows);
  await api('PATCH', outletPath(`/modifier-groups/${i.group.id}`), { key: `${key}:g`, body: { name, kind, minSelect, maxSelect } });
  for (const m of d.create) await api('POST', outletPath(`/modifier-groups/${i.group.id}/modifiers`), { body: m, key: `${key}:c${m.name}` });
  for (const m of d.update) await api('PATCH', outletPath(`/modifiers/${m.id}`), { body: m.body, key: `${key}:u${m.id}` });
  for (const id of d.remove) await api('DELETE', outletPath(`/modifiers/${id}`), { key: `${key}:d${id}` });
}, { invalidate: () => [outletKey('modifier-groups'), outletKey('menu')], ...done(() => (editingGroup.value = null)) });

const saveItem = (body: Record<string, unknown>) => items.save.mutate({ id: editing.value?.item?.id, body }, done(() => (editing.value = null)));
const removeItem = () => editing.value?.item && items.remove.mutate(editing.value.item.id, done(() => (editing.value = null)));
const saveCat = (v: { name: string; names: Record<string, string> }) => cats.save.mutate({ id: editingCat.value?.cat?.id, body: v }, done(() => (editingCat.value = null)));
const removeCat = () => editingCat.value?.cat && cats.remove.mutate(editingCat.value.cat.id, done(() => { editingCat.value = null; cat.value = 'all'; }));
const removeGroup = () => editingGroup.value?.group && groups.remove.mutate(editingGroup.value.group.id, done(() => (editingGroup.value = null)));
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => { if (tab.value === 'items') editing.value = { item: null }; else editingGroup.value = { group: null }; } }]);
useOpenLink(() => !!items.list.data.value, (id) => { const item = items.items.value.find((i) => i.id === id); if (item || id === 'new') { tab.value = 'items'; editing.value = { item: item ?? null }; } });
const TABS = [{ value: 'items' as const, label: t('mg.items') }, { value: 'choices' as const, label: t('mg.choices') }];
const selectedCat = computed(() => cats.items.value.find((c) => c.id === cat.value) ?? null);
</script>

<template>
  <main class="page space-y-4">
    <Segmented v-model="tab" :options="TABS" :label="t('mg.menu')" />

    <template v-if="tab === 'items'">
      <div class="flex gap-2">
        <input v-model="q" type="search" class="field" :placeholder="t('common.search')" :aria-label="t('common.search')" />
        <Btn variant="primary" class="shrink-0" @click="editing = { item: null }"><Plus class="size-5" aria-hidden="true" />{{ t('common.add') }}<Kbd keys="n" /></Btn>
      </div>
      <div class="-mx-4 flex gap-2 overflow-x-auto px-4" role="tablist">
        <Btn role="tab" :aria-selected="cat === 'all'" :variant="cat === 'all' ? 'selected' : 'secondary'" class="shrink-0 !min-h-11" @click="cat = 'all'">All</Btn>
        <Btn v-for="c in cats.items.value" :key="c.id" role="tab" :aria-selected="cat === c.id" :variant="cat === c.id ? 'selected' : 'secondary'" class="shrink-0 !min-h-11" @click="cat = c.id">{{ localName(c) }}</Btn>
        <Btn class="shrink-0 !min-h-11" :aria-label="t('mg.newCategory')" @click="editingCat = { cat: null }"><Plus class="size-5" aria-hidden="true" /></Btn>
        <Btn v-if="selectedCat" class="shrink-0 !min-h-11" :aria-label="t('mg.editCategory')" @click="editingCat = { cat: selectedCat }"><Pencil class="size-5" aria-hidden="true" /></Btn>
      </div>
      <AsyncState :q="items.list" :is-empty="(d) => d.length === 0" :empty="t('mg.itemsEmpty')" :hint="t('mg.itemsEmptyHint')">
        <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
          <ListRow v-for="i in shown" :key="i.id" :class="i.isAvailable ? '' : 'opacity-70'" @open="editing = { item: i }">
            <VegMark :type="i.vegType" />
            <span class="min-w-0 flex-1"><span class="block font-medium leading-snug">{{ localName(i) }}</span>
              <span class="num text-sm text-ink-2">{{ formatMoney(i.basePricePaise) }}<template v-if="cat === 'all' && i.categoryId"> · {{ categoryName(i.categoryId) }}</template></span></span>
            <template #end><Switch :model-value="i.isAvailable" :label="`${t('mg.available')}: ${i.name}`" @update:model-value="(v) => toggle.mutate({ id: i.id, isAvailable: v })" /></template>
          </ListRow>
        </ul>
      </AsyncState>
    </template>

    <template v-else>
      <Btn variant="primary" class="w-full" @click="editingGroup = { group: null }"><Plus class="size-5" aria-hidden="true" />{{ t('mg.newGroup') }}<Kbd keys="n" /></Btn>
      <AsyncState :q="groups.list" :is-empty="(d) => d.length === 0" :empty="t('mg.groupsEmpty')" :hint="t('mg.groupsEmptyHint')">
        <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
          <ListRow v-for="g in groups.items.value" :key="g.id" @open="editingGroup = { group: g }">
            <span class="min-w-0 flex-1"><span class="block font-medium">{{ g.name }}</span>
              <span class="text-sm text-ink-2">{{ g.modifiers.map((m) => m.name).join(', ') }}</span></span>
            <Chip tone="neutral">{{ t(`mg.kind.${g.kind}` as Key) }}</Chip>
            <Chip v-if="g.minSelect" tone="accent">{{ t('mg.required') }}</Chip>
          </ListRow>
        </ul>
      </AsyncState>
    </template>

    <ItemSheet :open="!!editing" :item="editing?.item ?? null" :categories="cats.items.value" :stations="stations.items.value" :groups="groups.items.value"
      :default-category="cat === 'all' ? '' : cat" :default-gst="outlet?.defaultGstBps" :busy="items.save.isPending.value || items.remove.isPending.value" @close="editing = null" @save="saveItem" @remove="removeItem" />
    <GroupSheet :open="!!editingGroup" :group="editingGroup?.group ?? null" :busy="applyGroup.isPending.value || groups.remove.isPending.value" @close="editingGroup = null"
      @save="(v) => applyGroup.mutate({ group: editingGroup!.group, v })" @remove="removeGroup" />
    <NameSheet :open="!!editingCat" :title="editingCat?.cat ? t('mg.editCategory') : t('mg.newCategory')" :name="editingCat?.cat?.name ?? ''" :names="editingCat?.cat?.names" translatable
      :removable="!!editingCat?.cat" :busy="cats.save.isPending.value" @close="editingCat = null" @save="saveCat" @remove="removeCat" />
  </main>
</template>
