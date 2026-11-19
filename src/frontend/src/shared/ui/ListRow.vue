<script setup lang="ts">
/** Tappable card row with an optional trailing control (switch, chip...) that does not trigger the row. */
defineEmits<{ open: [] }>();
</script>

<template>
  <li class="card flex min-h-16 items-center gap-2 p-2 pl-3">
    <button type="button" class="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left" @click="$emit('open')"><slot /></button>
    <slot name="end" />
  </li>
</template>
