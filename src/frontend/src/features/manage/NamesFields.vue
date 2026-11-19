<script setup lang="ts">
import Field from '../../shared/ui/Field.vue';
import type { Names } from '../../shared/api/types.ts';

/** Optional Gujarati / Hindi names. Search and the captain's menu use them automatically. */
const props = defineProps<{ modelValue: Names }>();
const emit = defineEmits<{ 'update:modelValue': [v: Names] }>();
const set = (lang: 'gu' | 'hi', v: string) => {
  const next = { ...props.modelValue, [lang]: v.trim() };
  if (!next[lang]) delete next[lang];
  emit('update:modelValue', next);
};
</script>

<template>
  <div class="grid grid-cols-2 gap-3">
    <Field label="ગુજરાતી" v-slot="{ id }"><input :id="id" class="field" :value="modelValue.gu ?? ''" lang="gu" @input="set('gu', ($event.target as HTMLInputElement).value)" /></Field>
    <Field label="हिन्दी" v-slot="{ id }"><input :id="id" class="field" :value="modelValue.hi ?? ''" lang="hi" @input="set('hi', ($event.target as HTMLInputElement).value)" /></Field>
  </div>
</template>
