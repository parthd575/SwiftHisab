<script setup lang="ts">
import { FileSpreadsheet as EmptyFileSpreadsheet } from 'lucide-vue-next';
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronRight } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import { GROUPS, reportTitle, tr, useCatalog } from './reports.ts';
import { rank } from '../../shared/lib/keys.ts';
import { ref } from 'vue';
import { t } from '../../shared/i18n/index.ts';
import { usePaletteSource } from '../../shared/lib/shortcuts.ts';

/** Every report this kind of business gets, grouped by what the owner is trying to find out. */
const router = useRouter(), q = useCatalog(), search = ref('');
const groups = computed(() => GROUPS.map((g) => ({ g, items: rank((q.data.value ?? []).filter((r) => r.group === g), search.value, (r) => `${reportTitle(r.key)} ${tr('rep.d', r.key)}`) })).filter((x) => x.items.length));
usePaletteSource(() => (q.data.value ?? []).map((r) => ({ id: `rep:${r.key}`, label: reportTitle(r.key), group: 'cp.go' as const, keywords: tr('rep.d', r.key), run: () => { router.push(`/reports/${r.key}`); } })));
</script>

<template>
  <main class="page space-y-6">
    <input v-model="search" class="field" type="search" :placeholder="t('rep.search')" :aria-label="t('rep.search')" autocomplete="off" />
    <AsyncState :icon="EmptyFileSpreadsheet" :q="q" :is-empty="() => groups.length === 0" :empty="t('rep.none')">
      <section v-for="grp in groups" :key="grp.g" :aria-labelledby="`g-${grp.g}`">
        <h2 :id="`g-${grp.g}`" class="eyebrow mb-2">{{ tr('rep.g', grp.g) }}</h2>
        <ul class="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
          <li v-for="r in grp.items" :key="r.key">
            <button type="button" class="card flex min-h-20 w-full items-center gap-3 p-4 text-left transition hover:bg-sunk" @click="router.push(`/reports/${r.key}`)">
              <span class="min-w-0 flex-1"><span class="block font-semibold">{{ reportTitle(r.key) }}</span><span class="block text-sm text-ink-2">{{ tr('rep.d', r.key) }}</span></span>
              <ChevronRight class="size-5 shrink-0 text-ink-2" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>
    </AsyncState>
  </main>
</template>
