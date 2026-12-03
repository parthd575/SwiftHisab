<script setup lang="ts">
import { BRAND } from '../brand.ts';

/** Logo tile + optional wordmark ("Swift" in ink, "Hisab" in the accent; the mark is a bill with an H on it). One component so the brand cannot drift between screens. */
withDefaults(defineProps<{ size?: 'md' | 'lg'; wordmark?: boolean; invert?: boolean }>(), { size: 'md', wordmark: true });
</script>

<template>
  <span class="inline-flex items-center gap-3">
    <span class="grid place-items-center rounded-xl bg-accent font-black text-accent-ink" :class="size === 'lg' ? 'size-12 text-2xl' : 'size-10 text-xl'" aria-hidden="true"><svg viewBox="0 0 40 40" :class="size === 'lg' ? 'size-9' : 'size-7'"><path d="M11 7h18a2 2 0 0 1 2 2v25l-3.5-2.4L24 34l-4-2.4L16 34l-3.5-2.4L9 34V9a2 2 0 0 1 2-2z" fill="currentColor" /><path d="M15.5 14v12M24.5 14v12M15.5 20h9" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" fill="none" /></svg></span>
    <span v-if="wordmark" class="font-extrabold tracking-tight" :class="size === 'lg' ? 'text-2xl' : 'text-lg'" :aria-label="BRAND">{{ BRAND.slice(0, 5) }}<span :class="invert ? 'text-[var(--accent-on-panel)]' : 'text-accent-strong'">{{ BRAND.slice(5) }}</span></span>
  </span>
</template>
