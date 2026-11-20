<script setup lang="ts">
import { BRAND } from '../brand.ts';

/** Logo tile + optional wordmark ("Swift" in ink, "Hisab" in the accent). One component so the brand cannot drift between screens. */
withDefaults(defineProps<{ size?: 'md' | 'lg'; wordmark?: boolean; invert?: boolean }>(), { size: 'md', wordmark: true });
</script>

<template>
  <span class="inline-flex items-center gap-3">
    <span class="grid place-items-center rounded-xl bg-accent font-black text-accent-ink" :class="size === 'lg' ? 'size-12 text-2xl' : 'size-10 text-xl'" aria-hidden="true">H</span>
    <span v-if="wordmark" class="font-extrabold tracking-tight" :class="size === 'lg' ? 'text-2xl' : 'text-lg'" :aria-label="BRAND">{{ BRAND.slice(0, 5) }}<span :class="invert ? 'text-[var(--accent-on-panel)]' : 'text-accent'">{{ BRAND.slice(5) }}</span></span>
  </span>
</template>
