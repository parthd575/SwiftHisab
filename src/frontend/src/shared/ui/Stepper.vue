<script setup lang="ts">
import { Minus, Plus, Trash2 } from 'lucide-vue-next';

defineProps<{ modelValue: number; max?: number }>();
const emit = defineEmits<{ 'update:modelValue': [n: number]; remove: [] }>();
</script>

<template>
  <div class="inline-flex items-center rounded-ctl border border-line bg-surface" role="group">
    <button class="btn btn-ghost !min-h-11 !px-3" :aria-label="modelValue <= 1 ? 'Remove' : 'Decrease'" @click="modelValue <= 1 ? emit('remove') : emit('update:modelValue', modelValue - 1)">
      <Trash2 v-if="modelValue <= 1" class="size-5 text-danger" aria-hidden="true" /><Minus v-else class="size-5" aria-hidden="true" />
    </button>
    <span class="num min-w-8 text-center font-semibold" aria-live="polite">{{ modelValue }}</span>
    <button class="btn btn-ghost !min-h-11 !px-3" aria-label="Increase" :disabled="max !== undefined && modelValue >= max" @click="emit('update:modelValue', modelValue + 1)"><Plus class="size-5" aria-hidden="true" /></button>
  </div>
</template>
