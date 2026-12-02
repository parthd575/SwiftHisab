<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatMoney } from '../lib/bill.ts';

const hours = ['10 am', '11 am', '12 pm', '1 pm', '2 pm', '3 pm', '4 pm', '5 pm', '6 pm', '7 pm', '8 pm', '9 pm'];
const data = { Today: [2100, 3400, 6200, 7900, 5100, 2600, 2900, 3800, 5600, 7400, 9800, 6100], 'Last 7 days': [15200, 24100, 43800, 52600, 33400, 19800, 23500, 28100, 39900, 51200, 64700, 40300] };
const range = ref<keyof typeof data>('Today');
const peak = computed(() => data[range.value].indexOf(Math.max(...data[range.value])));
const hover = ref<number | null>(null);
const shown = computed(() => hover.value ?? peak.value);
const max = computed(() => Math.max(...data[range.value]));
</script>

<template>
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div><h3>An owner dashboard you can check from home</h3><p class="mt-2 text-ink-2">Sales against the last period, busy hours, top items, payment mix, and what needs your attention.</p></div>
  </div>
  <div class="mt-5 flex flex-wrap items-end justify-between gap-3">
    <p aria-live="polite"><span class="num block font-display text-5xl font-bold leading-none">{{ formatMoney(data[range][shown]! * 100) }}</span><span class="text-ink-2">at {{ hours[shown] }}{{ shown === peak ? ', the busiest hour' : '' }}</span></p>
    <div class="seg" role="group" aria-label="Period">
      <button v-for="r in (Object.keys(data) as (keyof typeof data)[])" :key="r" type="button" class="press" :aria-pressed="range === r" @click="range = r"><span v-if="range === r" class="seg-pill" /><span class="seg-label">{{ r }}</span></button>
    </div>
  </div>
  <div class="mt-5 flex h-44 items-end gap-1 sm:gap-2" @pointerleave="hover = null">
    <button v-for="(v, i) in data[range]" :key="i" type="button" class="flex h-full flex-1 items-end" :aria-label="`${hours[i]}: ${formatMoney(v * 100)}`" @pointerenter="hover = i" @focus="hover = i" @click="hover = i">
      <span class="block h-full w-full origin-bottom rounded-t-[5px] transition-[transform,background-color] duration-500 ease-out-strong" :class="shown === i ? 'bg-blue' : 'bg-[#BFD9CC]'" :style="{ transform: `scaleY(${v / max})` }" />
    </button>
  </div>
  <p class="num mt-2 flex justify-between text-sm text-ink-2"><span>10 am</span><span>3 pm</span><span>9 pm</span></p>
</template>
