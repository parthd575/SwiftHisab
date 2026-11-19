<script setup lang="ts">
defineProps<{ modelValue: boolean; label?: string }>();
defineEmits<{ 'update:modelValue': [v: boolean] }>();
</script>

<template>
  <button type="button" role="switch" :aria-checked="modelValue" :aria-label="label" class="flex min-h-12 items-center justify-between gap-3 text-left" :class="$slots.default ? 'w-full' : ''" @click="$emit('update:modelValue', !modelValue)">
    <span v-if="$slots.default"><slot /></span>
    <span class="relative h-7 w-12 shrink-0 rounded-full transition-colors" :class="modelValue ? 'bg-accent' : 'bg-line'">
      <span class="absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform" :class="modelValue ? 'translate-x-5' : ''" />
    </span>
  </button>
</template>
