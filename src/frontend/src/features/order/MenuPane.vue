<script setup lang="ts">
import { computed, ref } from 'vue';
import { Search } from 'lucide-vue-next';
import MenuRow from './MenuRow.vue';
import Btn from '../../shared/ui/Btn.vue';
import { localName, t } from '../../shared/i18n/index.ts';
import type { Menu, MenuItem, OrderItem } from '../../shared/api/types.ts';

const props = defineProps<{ menu: Menu; counts: Map<string, number>; plainOf: (i: MenuItem) => OrderItem | undefined }>();
defineEmits<{ add: [i: MenuItem]; customise: [i: MenuItem]; qty: [line: OrderItem, n: number]; remove: [line: OrderItem] }>();

const q = ref('');
const cat = ref('all');
const hay = (i: MenuItem) => [i.name, ...Object.values(i.names)].join(' ').toLowerCase();

// Search spans every language the item is named in, so "paneer", "પનીર" and "पनीर" all find it.
const sections = computed(() => {
  const term = q.value.trim().toLowerCase();
  const all = [...props.menu.categories, ...(props.menu.uncategorized.length ? [{ id: 'none', name: '·', names: {}, items: props.menu.uncategorized }] : [])];
  return all.filter((c) => cat.value === 'all' || c.id === cat.value)
    .map((c) => ({ ...c, items: term ? c.items.filter((i) => hay(i).includes(term)) : c.items }))
    .filter((c) => c.items.length);
});
</script>

<template>
  <div>
    <div class="sticky top-0 z-10 -mx-4 space-y-2 bg-canvas/95 px-4 pb-2 pt-2 backdrop-blur">
      <div class="relative">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-2" aria-hidden="true" />
        <input v-model="q" type="search" class="field pl-10" :placeholder="t('common.search')" :aria-label="t('common.search')" />
      </div>
      <div class="-mx-4 flex gap-2 overflow-x-auto px-4" role="tablist">
        <Btn v-for="c in [{ id: 'all', name: '★', names: {} }, ...menu.categories]" :key="c.id" role="tab" :aria-selected="cat === c.id" :variant="cat === c.id ? 'primary' : 'secondary'" class="shrink-0 !min-h-11" @click="cat = c.id">{{ c.id === 'all' ? 'All' : localName(c) }}</Btn>
      </div>
    </div>
    <section v-for="s in sections" :key="s.id" class="mb-4">
      <h3 v-if="cat === 'all' && s.id !== 'none'" class="mb-2 mt-3 text-sm font-semibold uppercase tracking-wide text-ink-2">{{ localName(s) }}</h3>
      <ul class="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
        <MenuRow v-for="i in s.items" :key="i.id" :item="i" :count="counts.get(i.id) ?? 0" :plain="plainOf(i)"
          @add="$emit('add', i)" @customise="$emit('customise', i)" @qty="(n) => plainOf(i) && $emit('qty', plainOf(i)!, n)" @remove="plainOf(i) && $emit('remove', plainOf(i)!)" />
      </ul>
    </section>
  </div>
</template>
