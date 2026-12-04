<script setup lang="ts">
import type { Group } from './reports.ts';

/** A sheet of paper peeking out of the report's card, showing the kind of page it is. */
defineProps<{ group: Group; /** Sales has many reports, so its pages take turns. */ variant?: number }>();
</script>

<template>
  <svg viewBox="0 0 84 92" class="h-23 w-21" aria-hidden="true">
    <rect x="1" y="1" width="82" height="110" rx="8" fill="var(--surface)" stroke="var(--line)" />
    <g fill="var(--ink)"><rect x="11" y="12" width="28" height="5" rx="2.5" opacity=".8" /><rect x="11" y="21" width="18" height="4" rx="2" opacity=".25" /></g>
    <g fill="var(--tone)">
      <template v-if="group === 'sales' && variant === 1"><rect x="11" y="36" width="58" height="8" rx="3" /><rect x="11" y="49" width="42" height="8" rx="3" opacity=".75" /><rect x="11" y="62" width="30" height="8" rx="3" opacity=".5" /></template>
      <template v-else-if="group === 'sales' && variant === 2"><circle cx="41" cy="56" r="17" fill="none" stroke="var(--tone)" stroke-width="10" opacity=".35" /><path d="M41 39a17 17 0 0 1 12 29" fill="none" stroke="var(--tone)" stroke-width="10" /></template>
      <template v-else-if="group === 'sales' && variant === 3"><path d="M11 70l15-14 14 7 29-27" fill="none" stroke="var(--tone)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" /><circle cx="69" cy="36" r="5" /></template>
      <template v-else-if="group === 'sales'"><rect x="11" y="58" width="11" height="22" rx="2.5" /><rect x="26" y="46" width="11" height="34" rx="2.5" /><rect x="41" y="52" width="11" height="28" rx="2.5" /><rect x="56" y="36" width="11" height="44" rx="2.5" /></template>
      <template v-else-if="group === 'staff'"><circle cx="18" cy="43" r="7" /><circle cx="18" cy="63" r="7" opacity=".6" /><g fill="var(--ink)" opacity=".25"><rect x="30" y="40" width="40" height="5" rx="2.5" /><rect x="30" y="60" width="30" height="5" rx="2.5" /></g></template>
      <template v-else-if="group === 'service'"><path d="M42 80a24 24 0 1 1 24-24" fill="none" stroke="var(--tone)" stroke-width="8" stroke-linecap="round" /><path d="M42 56l9-10" stroke="var(--ink)" stroke-width="4" stroke-linecap="round" /></template>
      <template v-else-if="group === 'stock' || group === 'purchases'"><rect x="11" y="60" width="26" height="20" rx="4" /><rect x="41" y="60" width="26" height="20" rx="4" opacity=".6" /><rect x="26" y="36" width="26" height="20" rx="4" opacity=".8" /></template>
      <template v-else><g v-for="y in [36, 48, 60, 72]" :key="y"><rect x="11" :y="y" width="30" height="5" rx="2.5" fill="var(--ink)" opacity=".2" /><rect x="51" :y="y" width="20" height="5" rx="2.5" /></g></template>
    </g>
  </svg>
</template>
