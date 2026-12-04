<script setup lang="ts">
import { ref } from 'vue';
import { BarChart3, Table2 } from 'lucide-vue-next';

/** Chart frame + the table view every chart owes the reader (also the home of values that do not fit on the marks). */
defineProps<{ title: string; subtitle?: string; table?: { columns: string[]; rows: (string | number)[][] } }>();
const asTable = ref(false);
</script>

<template>
  <section class="card flex flex-col p-4 lg:p-5">
    <header class="mb-3 flex items-start justify-between gap-3">
      <div><h2 class="font-semibold">{{ title }}</h2><p v-if="subtitle" class="text-sm text-ink-2">{{ subtitle }}</p></div>
      <button v-if="table" type="button" class="btn btn-ghost !min-h-10 !px-2.5" :aria-pressed="asTable" :aria-label="asTable ? 'Show chart' : 'Show as table'" @click="asTable = !asTable">
        <component :is="asTable ? BarChart3 : Table2" class="size-5" aria-hidden="true" />
      </button>
    </header>
    <div v-if="table && asTable" class="max-h-72 overflow-auto">
      <table class="w-full text-sm"><thead class="text-left text-ink-2"><tr><th v-for="(c, i) in table.columns" :key="i" class="pb-2 pr-3 font-medium">{{ c }}</th></tr></thead>
        <tbody class="divide-y divide-line"><tr v-for="(r, i) in table.rows" :key="i"><td v-for="(c, j) in r" :key="j" class="num py-1.5 pr-3">{{ c }}</td></tr></tbody></table>
    </div>
    <slot v-else />
  </section>
</template>
