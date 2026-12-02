<script setup lang="ts">
import { ref } from 'vue';
import { LayoutGroup, m } from 'motion-v';

const stages = ['Checked in', 'Estimate', 'In work', 'Ready'];
const jobs = ref([
  { id: 'a', plate: 'Honda City', work: 'Brake pads and oil', stage: 0 },
  { id: 'b', plate: 'Activa 6G', work: 'General service', stage: 1 },
  { id: 'c', plate: 'Swift VXi', work: 'Clutch plate', stage: 2 },
  { id: 'd', plate: 'Splendor Plus', work: 'Chain set', stage: 0 },
]);
const note = ref('');
function advance(id: string) {
  const j = jobs.value.find((x) => x.id === id)!;
  j.stage = (j.stage + 1) % stages.length;
  note.value = `${j.plate} moved to ${stages[j.stage]}.`;
}
</script>

<template>
  <div class="app !rounded-none !bg-transparent">
    <LayoutGroup id="jobs">
      <div class="grid gap-2 sm:grid-cols-4">
        <div v-for="(s, i) in stages" :key="s" class="rounded-xl bg-p-sunk p-2 sm:min-h-[22rem]">
          <p class="flex justify-between px-1 pb-2 font-semibold">{{ s }}<span class="num text-p-ink-2">{{ jobs.filter((j) => j.stage === i).length }}</span></p>
          <m.button v-for="j in jobs.filter((x) => x.stage === i)" :key="j.id" layout :layout-id="j.id" type="button" class="app-card mb-2 block min-h-16 w-full p-2.5 text-left hover:!border-p-accent"
            :while-press="{ scale: 0.97 }" :transition="{ type: 'spring', duration: 0.5, bounce: 0.15 }" :aria-label="`${j.plate}, ${j.work}, ${s}. Move to next stage`" @click="advance(j.id)">
            <span class="block font-semibold leading-tight">{{ j.plate }}</span><span class="block text-p-ink-2">{{ j.work }}</span>
          </m.button>
        </div>
      </div>
    </LayoutGroup>
    <p class="mt-2 min-h-6 text-p-ink-2" aria-live="polite">{{ note }}</p>
  </div>
</template>
