<script setup lang="ts">
import { Minus, Plus, Trash2 } from 'lucide-vue-next';

/** `fixed`: the minus stays a minus (and stops at 1); removing is a separate button next to it. */
const props = defineProps<{ modelValue: number; max?: number; fixed?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [n: number]; remove: [] }>();
</script>

<template>
  <div class="inline-flex items-center rounded-ctl border border-line bg-surface" role="group">
    <button class="btn btn-ghost !min-h-11 !px-3" :aria-label="!props.fixed && modelValue <= 1 ? 'Remove' : 'Decrease'" :disabled="props.fixed && modelValue <= 1" @click="modelValue <= 1 ? emit('remove') : emit('update:modelValue', modelValue - 1)">
      <Trash2 v-if="!props.fixed && modelValue <= 1" class="size-5 text-danger" aria-hidden="true" /><Minus v-else class="size-5" aria-hidden="true" />
    </button>
    <span class="num min-w-8 text-center font-semibold" aria-live="polite">{{ modelValue }}</span>
    <button class="btn btn-ghost !min-h-11 !px-3" aria-label="Increase" :disabled="max !== undefined && modelValue >= max" @click="emit('update:modelValue', modelValue + 1)"><Plus class="size-5" aria-hidden="true" /></button>
  </div>
</template>
