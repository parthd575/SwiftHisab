<script setup lang="ts">
import { computed } from 'vue';

/** Trend in the de-emphasis ink; the current (last) point carries the accent. Decorative: the tile's value is the content. */
const props = defineProps<{ values: number[] }>();
const W = 72, H = 24, P = 3;
const pts = computed(() => {
  const v = props.values.slice(-12), lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  return v.map((x, i) => [P + (v.length <= 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (v.length - 1)), H - P - ((x - lo) / span) * (H - 2 * P)] as const);
});
const d = computed(() => pts.value.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(''));
</script>

<template>
  <svg :width="W" :height="H" aria-hidden="true" class="shrink-0">
    <path :d="d" pathLength="1" class="c-draw" fill="none" stroke="var(--ink-2)" stroke-opacity=".55" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    <circle v-if="pts.length" class="c-fade" :cx="pts[pts.length - 1]![0]" :cy="pts[pts.length - 1]![1]" r="3.5" fill="var(--s1)" stroke="var(--surface)" stroke-width="2" />
  </svg>
</template>
