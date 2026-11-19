<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Delete } from 'lucide-vue-next';

/** Numeric pad used for staff login and manager approval. `error` is a counter: each bump shakes and clears. */
const props = withDefaults(defineProps<{ length?: number; busy?: boolean; error?: number }>(), { length: 4, error: 0 });
const emit = defineEmits<{ complete: [pin: string] }>();
const pin = ref('');
const shaking = ref(false);

function press(d: string) {
  if (props.busy || pin.value.length >= props.length) return;
  pin.value += d;
  if (pin.value.length === props.length) emit('complete', pin.value);
}
const back = () => { if (!props.busy) pin.value = pin.value.slice(0, -1); };
function onKey(e: KeyboardEvent) {
  // Physical keyboards drive the pad, but never steal keystrokes meant for a text field (e.g. the staff code).
  if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')) return;
  if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') back();
}
watch(() => props.error, () => { pin.value = ''; shaking.value = true; setTimeout(() => (shaking.value = false), 300); navigator.vibrate?.(60); });
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="mx-auto w-full max-w-72 select-none">
    <div class="mb-5 flex justify-center gap-3" :class="{ shake: shaking }" role="status" :aria-label="`${pin.length} of ${length} digits entered`">
      <span v-for="i in length" :key="i" class="size-4 rounded-full border-2 border-ink-2 transition" :class="i <= pin.length ? 'border-accent bg-accent' : ''" />
    </div>
    <div class="grid grid-cols-3 gap-2">
      <button v-for="d in ['1','2','3','4','5','6','7','8','9']" :key="d" class="btn btn-secondary !min-h-16 text-2xl num" @click="press(d)">{{ d }}</button>
      <span />
      <button class="btn btn-secondary !min-h-16 text-2xl num" @click="press('0')">0</button>
      <button class="btn btn-ghost !min-h-16" aria-label="Backspace" @click="back"><Delete class="size-6" aria-hidden="true" /></button>
    </div>
  </div>
</template>
