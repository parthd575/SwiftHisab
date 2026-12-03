<script setup lang="ts">
import { Delete } from 'lucide-vue-next';
import { t } from '../i18n/index.ts';

/** Amount keypad for touch tills, so the phone keyboard never covers the total. Writes plain text like "1218.50". */
const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{ 'update:modelValue': [v: string] }>();
function press(k: string) {
  const v = props.modelValue;
  if (k === '.' ? v.includes('.') : /\.\d\d$/.test(v) || v.replace(/\D/g, '').length >= 9) return;
  emit('update:modelValue', k === '.' && !v ? '0.' : v === '0' && k !== '.' ? k : v + k);
}
</script>

<template>
  <div class="grid select-none grid-cols-3 gap-1.5" role="group" :aria-label="t('pay.amount')">
    <button v-for="k in ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0']" :key="k" type="button" class="btn btn-secondary num !min-h-13 text-2xl short:!min-h-11 active:!bg-sunk" @click="press(k)">{{ k }}</button>
    <button type="button" class="btn btn-secondary !min-h-13 active:!bg-sunk short:!min-h-11" :aria-label="t('pin.backspace')" @click="emit('update:modelValue', modelValue.slice(0, -1))"><Delete class="size-6" aria-hidden="true" /></button>
  </div>
</template>
