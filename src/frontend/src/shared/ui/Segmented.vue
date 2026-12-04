<script setup lang="ts" generic="T extends string | number">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{ modelValue: T; options: { value: T; label: string }[]; label?: string }>();
defineEmits<{ 'update:modelValue': [v: T] }>();

// One white key slides under the words. It is measured, because words (and languages) differ in width.
const root = ref<HTMLElement>();
const key = ref<{ left: string; width: string }>();
const slide = ref(false); // off until it has been placed once, so it never flies in when a page opens
let ro: ResizeObserver | undefined;
function place() {
  const el = root.value?.querySelector<HTMLElement>('[aria-checked=true]');
  key.value = el ? { left: `${el.offsetLeft}px`, width: `${el.offsetWidth}px` } : undefined;
}
onMounted(() => { ro = new ResizeObserver(place); ro.observe(root.value!); place(); requestAnimationFrame(() => (slide.value = true)); });
onBeforeUnmount(() => ro?.disconnect());
watch(() => [props.modelValue, props.options], () => nextTick(place));
</script>

<template>
  <div ref="root" class="relative flex w-max min-w-full gap-1 rounded-ctl bg-sunk p-1" role="radiogroup" :aria-label="label">
    <span v-if="key" class="absolute inset-y-1 rounded-[4px] bg-surface shadow-[var(--lift)]" :class="slide && 'transition-[left,width] duration-200'" :style="key" aria-hidden="true" />
    <button v-for="o in options" :key="String(o.value)" type="button" role="radio" :aria-checked="o.value === modelValue"
      class="btn relative !min-h-11 flex-1 whitespace-nowrap !px-2" :class="o.value === modelValue ? 'text-ink' : 'text-ink-2'" @click="$emit('update:modelValue', o.value)">{{ o.label }}</button>
  </div>
</template>
