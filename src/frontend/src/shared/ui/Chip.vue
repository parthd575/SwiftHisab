<script setup lang="ts">
import type { Component } from 'vue';

/** Status is always icon + word + colour, never colour alone. */
defineProps<{ tone: 'neutral' | 'accent' | 'info' | 'teal' | 'ok' | 'danger'; icon?: Component }>();
const TONES = {
  neutral: 'bg-sunk text-ink-2', accent: 'bg-accent-soft text-accent-strong', info: 'bg-info-soft text-info',
  teal: 'bg-teal-soft text-teal', ok: 'bg-ok-soft text-ok', danger: 'bg-danger-soft text-danger',
} as const;
</script>

<template>
  <span class="chip" :class="TONES[tone]"><component :is="icon" v-if="icon" class="size-4" aria-hidden="true" /><slot /></span>
</template>
