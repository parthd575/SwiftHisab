<script setup lang="ts">
import type { VegType } from '../api/types.ts';

/** Indian food-label convention: green dot veg, red/brown triangle-ish dot non-veg, amber egg. Shape differs too. */
const props = defineProps<{ type: VegType }>();
const C = { veg: 'var(--ok)', jain: 'var(--ok)', non_veg: 'var(--danger)', egg: 'var(--accent-strong)' } as const;
const L = { veg: 'Vegetarian', jain: 'Jain', non_veg: 'Non-vegetarian', egg: 'Contains egg' } as const;
</script>

<template>
  <svg viewBox="0 0 16 16" class="size-4 shrink-0" role="img" :aria-label="L[props.type]">
    <rect x="1" y="1" width="14" height="14" rx="2" fill="none" :stroke="C[props.type]" stroke-width="1.5" />
    <polygon v-if="props.type === 'non_veg'" points="8,4 12,11.5 4,11.5" :fill="C[props.type]" />
    <circle v-else cx="8" cy="8" r="3.2" :fill="C[props.type]" />
  </svg>
</template>
