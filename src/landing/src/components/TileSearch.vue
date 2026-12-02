<script setup lang="ts">
import { computed, ref } from 'vue';
import { Search } from 'lucide-vue-next';
import { fuzzy } from '../lib/search.ts';

const all = ['Paneer Tikka · menu item', 'Table 7 · open order', 'Daily close · report', 'Kitchen display · screen', 'GST summary by HSN · report', 'Staff and roles · screen', 'Dal Khichdi · menu item'];
const q = ref('');
const found = computed(() => all.filter((x) => fuzzy(q.value, x.split(' · ')[0]!)).slice(0, 4));
</script>

<template>
  <h3>Press / and type what you want</h3>
  <p class="mt-2 text-on-carbon-2">Screens, tables, dishes and actions, typos forgiven.</p>
  <label class="mt-5 flex min-h-12 items-center gap-2 rounded-xl bg-white px-3 text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-yellow">
    <Search :size="17" aria-hidden="true" /><span class="sr-only">Try the search</span>
    <input v-model="q" type="search" placeholder="Try “pnr tka”" autocomplete="off" class="w-full bg-transparent py-3 outline-none placeholder:text-ink-2" />
  </label>
  <ul class="mt-3 min-h-44" aria-live="polite">
    <li v-for="f in found" :key="f" class="flex justify-between gap-3 border-b border-carbon-line py-2.5"><span class="font-semibold">{{ f.split(' · ')[0] }}</span><span class="text-on-carbon-2">{{ f.split(' · ')[1] }}</span></li>
    <li v-if="!found.length" class="py-2.5 text-on-carbon-2">No match. Try “table” or “gst”.</li>
  </ul>
</template>
