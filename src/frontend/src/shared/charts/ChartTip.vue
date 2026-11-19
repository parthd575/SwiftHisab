<script setup lang="ts">
import { computed } from 'vue';
import { tip } from './tip.ts';

// Flip to the left of the pointer near the right edge so it never clips off-screen.
const left = computed(() => tip.x > window.innerWidth - 200);
</script>

<template>
  <div v-if="tip.show" class="pointer-events-none fixed z-[60] min-w-36 rounded-ctl border border-line bg-surface px-3 py-2 text-sm shadow-lg"
    :style="{ left: `${tip.x}px`, top: `${tip.y}px`, transform: `translate(${left ? 'calc(-100% - 12px)' : '12px'}, -50%)` }" role="tooltip">
    <p class="text-xs text-ink-2">{{ tip.title }}</p>
    <p v-for="r in tip.rows" :key="r.label" class="mt-0.5 flex items-center gap-2">
      <svg width="14" height="6" aria-hidden="true"><line x1="0" y1="3" x2="14" y2="3" :stroke="r.color ?? 'var(--s1)'" stroke-width="2.5" stroke-linecap="round" :stroke-dasharray="r.dashed ? '3 3' : undefined" /></svg>
      <span class="num font-semibold">{{ r.value }}</span><span class="text-ink-2">{{ r.label }}</span>
    </p>
  </div>
</template>
