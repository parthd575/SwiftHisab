<script setup lang="ts">
import { computed, ref } from 'vue';
import { Search } from 'lucide-vue-next';
import MenuKey from './MenuKey.vue';
import CategoryKeys from '../../shared/ui/CategoryKeys.vue';
import { hueOf } from '../../shared/lib/department.ts';
import { vRoving } from '../../shared/lib/roving.ts';
import { allNames, localName, t } from '../../shared/i18n/index.ts';
import { rank } from '../../shared/lib/keys.ts';
import type { Menu, MenuItem, OrderItem } from '../../shared/api/types.ts';

const props = defineProps<{ menu: Menu; counts: Map<string, number>; plainOf: (i: MenuItem) => OrderItem | undefined }>();
defineEmits<{ add: [i: MenuItem]; customise: [i: MenuItem]; qty: [line: OrderItem, n: number]; remove: [line: OrderItem] }>();

const q = ref('');
const cat = ref('all');

// Search spans every language the item is named in and forgives typos, so "paneer", "panner", "પનીર" and "पनीर" all find it.
const sections = computed(() => {
  const term = q.value.trim();
  const all = [...props.menu.categories, ...(props.menu.uncategorized.length ? [{ id: 'none', name: '·', names: {}, items: props.menu.uncategorized }] : [])];
  // Typing searches the whole menu as one list, best match first (a typo in Drinks should not sit under Starters).
  if (term) { const hits = rank(all.flatMap((c) => c.items), term, allNames); return hits.length ? [{ id: 'none', name: '·', names: {}, items: hits }] : []; }
  // Quick picks: the owner's pinned dishes, then this outlet's most-ordered ones, only while browsing "All".
  const flat = all.flatMap((c) => c.items).filter((i) => i.isAvailable);
  const quickIds = new Set([...flat.filter((i) => i.isFavourite), ...(props.menu.popular ?? []).map((id) => flat.find((i) => i.id === id)).filter((i): i is MenuItem => !!i)].map((i) => i.id));
  const quick = [...quickIds].slice(0, 8).map((id) => flat.find((i) => i.id === id)!);
  return [...(cat.value === 'all' && quick.length ? [{ id: 'quick', name: t('order.quick'), names: {}, items: quick }] : []), ...all.filter((c) => cat.value === 'all' || c.id === cat.value)].filter((c) => c.items.length);
});
</script>

<template>
  <div v-roving="'[data-nav]'" data-menu>
    <div class="sticky top-0 z-10 -mx-4 flex flex-col gap-2 bg-canvas px-4 py-2.5 lg:flex-row lg:items-start">
      <div class="relative lg:w-60 lg:shrink-0">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-2" aria-hidden="true" />
        <input v-model="q" type="search" class="field !min-h-11 pl-10" :placeholder="t('common.search')" :aria-label="t('common.search')" autocomplete="off" />
      </div>
      <CategoryKeys v-model="cat" :categories="menu.categories" class="-mx-4 px-4 lg:mx-0 lg:px-0" />
    </div>
    <p v-if="!sections.length" class="py-10 text-center text-ink-2">{{ t('order.noMatch', { q: q.trim() }) }}</p>
    <section v-for="s in sections" :key="s.id" class="mb-4">
      <h2 v-if="!q.trim() && cat === 'all' && s.id !== 'none'" class="mb-1.5 font-semibold text-ink-2">{{ localName(s) }}</h2>
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(10.25rem,1fr))] gap-2.5">
        <MenuKey v-for="i in s.items" :key="i.id" :item="i" :hue="hueOf(menu.categories, i.categoryId)" :category="menu.categories.find((c) => c.id === i.categoryId)?.name" :count="counts.get(i.id) ?? 0" :plain="plainOf(i)"
          @add="$emit('add', i)" @customise="$emit('customise', i)" @qty="(n) => plainOf(i) && $emit('qty', plainOf(i)!, n)" @remove="plainOf(i) && $emit('remove', plainOf(i)!)" />
      </ul>
    </section>
  </div>
</template>
