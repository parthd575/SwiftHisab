<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useDialog } from '../shared/lib/dialog.ts';
import { Search } from 'lucide-vue-next';
import Kbd from '../shared/ui/Kbd.vue';
import { rank } from '../shared/lib/keys.ts';
import { paletteItems, paletteOpen, type PaletteItem } from '../shared/lib/shortcuts.ts';
import { t, type Key } from '../shared/i18n/index.ts';

/** "/" opens this anywhere: type to find a screen, table, menu item or action; arrows + Enter to run it. */
const input = ref<HTMLInputElement>();
const q = ref('');
const active = ref(0);
const el = useDialog(() => paletteOpen.value, () => { q.value = ''; active.value = 0; input.value?.focus(); });
const ORDER: Key[] = ['cp.go', 'cp.tables', 'cp.menu', 'cp.staff', 'cp.settings', 'cp.actions'];

const flat = computed<PaletteItem[]>(() => {
  if (!paletteOpen.value) return [];
  const all = paletteItems().sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group));
  if (q.value.trim()) return rank(all, q.value, (i) => `${i.label} ${i.keywords ?? ''}`).slice(0, 30);
  const seen = new Map<Key, number>(); // no query: a short taste of each group, not 60 menu items
  return all.filter((i) => { const n = (seen.get(i.group) ?? 0) + 1; seen.set(i.group, n); return n <= 6; });
});
const groups = computed(() => {
  const out: { key: Key; rows: { item: PaletteItem; idx: number }[] }[] = [];
  flat.value.forEach((item, idx) => {
    let g = out.find((x) => x.key === item.group);
    if (!g) out.push(g = { key: item.group, rows: [] });
    g.rows.push({ item, idx });
  });
  return out;
});

watch(q, () => { active.value = 0; });
watch(active, async () => { await nextTick(); el.value?.querySelector(`#cp-${active.value}`)?.scrollIntoView({ block: 'nearest' }); });

function run(item?: PaletteItem) { if (!item) return; paletteOpen.value = false; item.run(); }
function onKey(e: KeyboardEvent) {
  const n = flat.value.length;
  if (e.key === 'ArrowDown' && n) { e.preventDefault(); active.value = (active.value + 1) % n; }
  else if (e.key === 'ArrowUp' && n) { e.preventDefault(); active.value = (active.value - 1 + n) % n; }
  else if (e.key === 'Enter') { e.preventDefault(); run(flat.value[active.value]); }
}
</script>

<template>
  <dialog ref="el" :aria-label="t('sc.searchLabel')" class="pop m-0 mx-auto mt-[10dvh] w-[min(38rem,calc(100vw-1.5rem))] overflow-hidden rounded-3xl border border-line bg-surface p-0 text-ink backdrop:bg-black/50"
    @close="paletteOpen = false" @click.self="paletteOpen = false" @keydown="onKey">
    <div v-if="paletteOpen" class="p-3">
      <div class="relative">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-2" aria-hidden="true" />
        <input ref="input" v-model="q" class="field pl-10" type="text" role="combobox" aria-expanded="true" aria-controls="cp-list" :aria-activedescendant="flat.length ? `cp-${active}` : undefined"
          autocomplete="off" autocapitalize="off" spellcheck="false" :placeholder="t('sc.search')" :aria-label="t('sc.searchLabel')" />
      </div>
      <ul id="cp-list" role="listbox" :aria-label="t('sc.searchLabel')" class="mt-2 max-h-[52dvh] overflow-y-auto overscroll-contain">
        <li v-if="!flat.length" class="px-3 py-8 text-center text-ink-2" role="presentation">{{ t('sc.noMatch', { q }) }}</li>
        <template v-for="g in groups" :key="g.key">
          <li role="presentation" class="eyebrow px-3 pb-1 pt-3">{{ t(g.key) }}</li>
          <li v-for="r in g.rows" :id="`cp-${r.idx}`" :key="r.item.id" role="option" :aria-selected="r.idx === active"
            class="flex min-h-12 cursor-pointer items-center gap-3 rounded-ctl px-3" :class="r.idx === active ? 'bg-accent-soft text-accent-strong' : ''" @pointermove="active = r.idx" @click="run(r.item)">
            <component :is="r.item.icon" v-if="r.item.icon" class="size-5 shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate font-medium">{{ r.item.label }}</span>
            <span v-if="r.item.hint" class="shrink-0 text-sm text-ink-2"><Kbd v-if="r.item.hint.startsWith('@')" :keys="r.item.hint.slice(1)" always /><template v-else>{{ r.item.hint }}</template></span>
          </li>
        </template>
      </ul>
      <p class="mt-2 hidden border-t border-line px-3 pt-2 text-sm text-ink-2 lg:block">{{ t('sc.hintNav') }}</p>
    </div>
  </dialog>
</template>
