<script setup lang="ts" generic="T extends string | number">
defineProps<{ modelValue: T; options: { value: T; label: string }[]; label?: string }>();
defineEmits<{ 'update:modelValue': [v: T] }>();
</script>

<template>
  <div class="flex w-max min-w-full gap-1 rounded-ctl bg-sunk p-1" role="radiogroup" :aria-label="label">
    <button v-for="o in options" :key="String(o.value)" type="button" role="radio" :aria-checked="o.value === modelValue"
      class="btn !min-h-11 flex-1 whitespace-nowrap !px-2" :class="o.value === modelValue ? 'bg-surface text-ink shadow-sm' : 'text-ink-2'" @click="$emit('update:modelValue', o.value)">{{ o.label }}</button>
  </div>
</template>
