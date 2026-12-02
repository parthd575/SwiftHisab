<script setup lang="ts">
import { computed, ref } from 'vue';
import { Circle, ReceiptText, Sparkles, Utensils } from 'lucide-vue-next';
import { formatMoney } from '../lib/bill.ts';

// Same four states, words and icons as the app: status is never colour alone.
const states = [
  { word: 'Vacant', icon: Circle, cls: 'border-p-line bg-p-surface text-p-ink-2' },
  { word: 'Occupied', icon: Utensils, cls: 'border-p-accent bg-p-accent-soft text-p-ink' },
  { word: 'Bill printed', icon: ReceiptText, cls: 'border-p-info bg-p-info-soft text-p-ink' },
  { word: 'Cleaning', icon: Sparkles, cls: 'border-teal-700 bg-teal-50 text-p-ink' },
];
const tables = ref([1, 0, 2, 1, 0, 3, 1, 0, 0].map((state, i) => ({ no: i + 1, state, paise: [84000, 52500, 126000, 118500, 39000, 66000, 71500, 48000, 93000][i]! })));
const next = (i: number) => { const t = tables.value[i]!; t.state = (t.state + 1) % states.length; };
const open = computed(() => tables.value.filter((t) => t.state === 1 || t.state === 2));
const running = computed(() => open.value.reduce((a, t) => a + t.paise, 0));
</script>

<template>
  <div class="app !rounded-none !bg-transparent">
    <p class="flex flex-wrap justify-between gap-2 pb-3"><strong class="text-base">Ground floor</strong><span class="num text-p-ink-2" aria-live="polite">{{ open.length }} tables in use, {{ formatMoney(running) }} running</span></p>
    <ul class="grid grid-cols-3 gap-2 sm:gap-3">
      <li v-for="(t, i) in tables" :key="t.no">
        <button type="button" class="press flex aspect-square w-full flex-col justify-between rounded-xl border-2 p-1.5 text-left min-[360px]:p-2.5 sm:aspect-[4/3] sm:p-3.5" :class="states[t.state]!.cls" @click="next(i)">
          <span class="font-display text-2xl font-bold">T{{ t.no }}</span>
          <span>
            <span class="num block font-semibold" :class="t.state === 1 || t.state === 2 ? '' : 'invisible'">{{ formatMoney(t.paise) }}</span>
            <span class="flex items-center gap-1 text-[.6875rem] min-[360px]:text-xs sm:text-sm"><component :is="states[t.state]!.icon" :size="13" class="shrink-0" aria-hidden="true" />{{ states[t.state]!.word }}</span>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>
