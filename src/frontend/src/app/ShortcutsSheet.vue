<script setup lang="ts">
import { computed } from 'vue';
import Sheet from '../shared/ui/Sheet.vue';
import Kbd from '../shared/ui/Kbd.vue';
import { activeShortcuts, helpOpen } from '../shared/lib/shortcuts.ts';
import { t, type Key } from '../shared/i18n/index.ts';

/** Lists what works on the current screen, straight from the registry, so it can never go stale. */
const STATIC: { keys: string; label: Key; group: Key }[] = [
  { keys: 'ctrl+enter', label: 'sc.save', group: 'sc.g.sheets' }, { keys: 'escape', label: 'sc.close', group: 'sc.g.sheets' },
  { keys: 'arrowdown', label: 'sc.arrows', group: 'sc.g.focus' }, { keys: 'enter', label: 'sc.enter', group: 'sc.g.focus' },
];
const ORDER: Key[] = ['sc.g.global', 'sc.g.floor', 'sc.g.order', 'sc.g.pay', 'sc.g.kitchen', 'sc.g.lists', 'sc.g.focus', 'sc.g.sheets'];
const groups = computed(() => {
  if (!helpOpen.value) return [];
  const rows = [...activeShortcuts().map((s) => ({ keys: s.keys, label: s.label, group: s.group })), ...STATIC];
  return ORDER.map((g) => ({ g, rows: rows.filter((r) => r.group === g) })).filter((x) => x.rows.length);
});
</script>

<template>
  <Sheet :open="helpOpen" :title="t('sc.title')" @close="helpOpen = false">
    <div class="space-y-4">
      <section v-for="x in groups" :key="x.g">
        <h3 class="eyebrow mb-1">{{ t(x.g) }}</h3>
        <ul class="divide-y divide-line">
          <li v-for="r in x.rows" :key="r.keys + r.label" class="flex min-h-11 items-center justify-between gap-3 py-1.5"><span>{{ t(r.label) }}</span><Kbd :keys="r.keys" always /></li>
        </ul>
      </section>
    </div>
  </Sheet>
</template>
