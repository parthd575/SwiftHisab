<script setup lang="ts">
import { computed } from 'vue';
import { keyTokens } from '../lib/keys.ts';
import { shortcutsOn } from '../lib/shortcuts.ts';

/** Key hint. Hidden on touch-sized screens and when shortcuts are switched off. `always` shows it at every width (cheat-sheet). */
const props = defineProps<{ keys: string; always?: boolean }>();
const tokens = computed(() => keyTokens(props.keys));
</script>

<template>
  <span v-if="shortcutsOn || always" class="items-center gap-0.5" :class="always ? 'inline-flex' : 'hidden lg:inline-flex'" aria-hidden="true">
    <kbd v-for="k in tokens" :key="k" class="min-w-5 rounded border border-line bg-sunk px-1 text-center font-sans text-xs font-semibold leading-5 text-ink-2">{{ k }}</kbd>
  </span>
</template>
