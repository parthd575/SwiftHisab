<script setup lang="ts">
import { FileSpreadsheet as EmptyFileSpreadsheet } from 'lucide-vue-next';
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import AsyncState from '../../shared/ui/AsyncState.vue';
import ReportArt from './ReportArt.vue';
import { GROUPS, reportTitle, tr, useCatalog, type Group } from './reports.ts';
import { rank } from '../../shared/lib/keys.ts';
import { ref } from 'vue';
import { t } from '../../shared/i18n/index.ts';

const TONE: Record<Group, string> = { sales: 'tone-n0', tax: 'tone-n1', staff: 'tone-n2', stock: 'tone-n3', service: 'tone-n0', purchases: 'tone-n2', control: 'tone-n1' };

/** Every report this kind of business gets, grouped by what the owner is trying to find out. */
const router = useRouter(), q = useCatalog(), search = ref('');
const groups = computed(() => GROUPS.map((g) => ({ g, items: rank((q.data.value ?? []).filter((r) => r.group === g), search.value, (r) => `${reportTitle(r.key)} ${tr('rep.d', r.key)}`) })).filter((x) => x.items.length));
</script>

<template>
  <main class="page space-y-6">
    <input v-model="search" class="field" type="search" :placeholder="t('rep.search')" :aria-label="t('rep.search')" autocomplete="off" />
    <AsyncState :icon="EmptyFileSpreadsheet" :q="q" :is-empty="() => groups.length === 0" :empty="t('rep.none')">
      <section v-for="grp in groups" :key="grp.g" :aria-labelledby="`g-${grp.g}`">
        <h2 :id="`g-${grp.g}`" class="eyebrow mb-2">{{ tr('rep.g', grp.g) }}</h2>
        <ul class="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
          <li v-for="(r, i) in grp.items" :key="r.key">
            <button type="button" class="card group relative flex min-h-24 w-full items-center overflow-hidden p-4 pr-32 text-left transition-transform active:scale-[.98]" @click="router.push(`/reports/${r.key}`)">
              <span class="min-w-0 flex-1"><span class="block font-display text-lg font-semibold leading-tight">{{ reportTitle(r.key) }}</span><span class="mt-1 block text-sm text-ink-2">{{ tr('rep.d', r.key) }}</span></span>
              <!-- The sheet rises a little when pointed at, like a page pulled from a file. -->
              <span class="lit absolute inset-y-0 right-0 w-28" :class="TONE[grp.g]" aria-hidden="true"><ReportArt :group="grp.g" :variant="i % 4" class="absolute left-3.5 top-4 drop-shadow-md transition-transform duration-200 pointer-fine:group-hover:-translate-y-1.5" /></span>
            </button>
          </li>
        </ul>
      </section>
    </AsyncState>
  </main>
</template>
