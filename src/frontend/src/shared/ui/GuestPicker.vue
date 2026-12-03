<script setup lang="ts">
import Btn from './Btn.vue';

/** Tap-a-number guest count (used when opening a table and when correcting it later). */
withDefaults(defineProps<{ modelValue: number; max?: number }>(), { max: 12 });
defineEmits<{ 'update:modelValue': [n: number] }>();
</script>

<template>
  <div class="grid grid-cols-6 gap-2" role="radiogroup">
    <Btn v-for="n in max" :key="n" role="radio" :aria-checked="modelValue === n" :variant="modelValue === n ? 'selected' : 'secondary'" class="!min-h-14 !px-0 text-xl num" @click="$emit('update:modelValue', n)">{{ n }}</Btn>
  </div>
</template>
