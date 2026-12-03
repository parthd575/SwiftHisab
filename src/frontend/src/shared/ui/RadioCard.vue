<script setup lang="ts">
/** One choice in a radio group, drawn as a card (accent colours, theme modes). The selected state is a border + tint, never colour alone: callers add a check or label. */
defineProps<{ selected: boolean }>();
</script>

<template>
  <button type="button" role="radio" :aria-checked="selected" class="flex flex-col items-center justify-center gap-1.5 rounded-ctl border-2 p-2 text-sm font-medium transition"
    :class="selected ? 'border-accent-strong bg-accent-soft text-accent-strong' : 'border-line hover:bg-sunk'"><slot /></button>
</template>
