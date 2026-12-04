<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Check, Delete } from 'lucide-vue-next';
import { isTyping } from '../lib/keys.ts';
import { t } from '../i18n/index.ts';

/**
 * Numeric pad for staff login and manager approval. PINs are 4 to 6 digits, so nothing is submitted until the person confirms
 * (check key or Enter): auto-submitting at 4 digits would reject, and count as a failed attempt, every longer PIN.
 * `error` is a counter: each bump shakes, shows the error colour and clears the entry. Digits are never shown, only dots.
 */
const props = withDefaults(defineProps<{ min?: number; max?: number; busy?: boolean; error?: number }>(), { min: 4, max: 6, error: 0 });
const emit = defineEmits<{ complete: [pin: string] }>();
const pin = ref('');
const shaking = ref(false);
const bad = ref(false);
const dots = computed(() => Math.max(props.min, pin.value.length));
const ready = computed(() => pin.value.length >= props.min && !props.busy);

function press(d: string) { if (!props.busy && pin.value.length < props.max) { pin.value += d; bad.value = false; } }
const back = () => { if (!props.busy) pin.value = pin.value.slice(0, -1); };
const submit = () => { if (ready.value) emit('complete', pin.value); };
function onKey(e: KeyboardEvent) {
  // Physical keyboards drive the pad, but never steal keystrokes meant for a text field (e.g. the staff code).
  if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^\d$/.test(e.key)) press(e.key);
  else if (e.key === 'Backspace') back();
  else if (e.key === 'Enter' && ready.value && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); submit(); }
}
watch(() => props.error, () => {
  pin.value = ''; shaking.value = true; bad.value = true; navigator.vibrate?.(60);
  setTimeout(() => (shaking.value = false), 300);
});
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="night mx-auto w-full max-w-80 select-none rounded-[12px] bg-linear-to-b from-[oklch(.32_calc(.03*var(--tint))_var(--hue))] to-[oklch(.216_calc(.023*var(--tint))_var(--hue))] p-3.5 shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_24px_34px_-20px_rgb(11_32_25/.7)]">
    <div class="lcd mb-3.5 flex h-16 items-center justify-center gap-3.5 rounded-card" :class="{ shake: shaking }" role="status" :aria-busy="busy || undefined"
      :aria-label="t('pin.entered', { n: pin.length })">
      <span v-for="i in dots" :key="i" class="size-5 rounded-full border-2 transition duration-150"
        :class="[i <= pin.length ? (bad ? 'border-[#FF8A7A] bg-[#FF8A7A]' : 'scale-110 border-accent bg-accent') : bad ? 'border-[#FF8A7A]' : 'border-[oklch(.608_calc(.064*var(--tint))_var(--hue))]', busy ? 'animate-pulse' : '']" />
    </div>
    <div class="grid grid-cols-3 gap-2.5">
      <button v-for="d in ['1','2','3','4','5','6','7','8','9']" :key="d" type="button" class="key num" @click="press(d)">{{ d }}</button>
      <button type="button" class="key" :class="ready && 'key-go'" :disabled="!ready" :aria-label="t('common.confirm')" @click="submit"><Check class="size-7" aria-hidden="true" /></button>
      <button type="button" class="key num" @click="press('0')">0</button>
      <button type="button" class="key" :aria-label="t('pin.backspace')" @click="back"><Delete class="size-6" aria-hidden="true" /></button>
    </div>
  </div>
</template>
