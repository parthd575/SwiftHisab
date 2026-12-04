<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { ScanBarcode } from 'lucide-vue-next';

const bars = [3, 1, 1, 2, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 3];
const scanning = ref(false);
const count = ref(0);
let timer: ReturnType<typeof setTimeout> | undefined;
function scan() {
  if (scanning.value) return;
  scanning.value = true;
  timer = setTimeout(() => { scanning.value = false; count.value++; }, 700);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <h3>The phone camera is the scanner</h3>
  <p class="mt-2">Use it to sell, or to add a new product.</p>
  <div class="relative mt-5 flex min-h-36 flex-1 max-h-52 items-stretch justify-center gap-[3px] overflow-hidden rounded-xl bg-white px-5 py-4" aria-hidden="true">
    <span v-for="(w, i) in bars" :key="i" :class="i % 2 ? 'bg-transparent' : 'bg-ink'" :style="{ width: `${w * 2.5}px` }" />
    <span class="absolute inset-x-3 top-3 h-0.5 bg-void transition-[transform,opacity]" :class="scanning ? 'translate-y-[7rem] opacity-100 duration-700 ease-linear' : 'translate-y-0 opacity-0 duration-0'" />
  </div>
  <button type="button" class="btn mt-4 bg-ink text-white" @click="scan"><ScanBarcode :size="18" aria-hidden="true" />{{ scanning ? 'Scanning' : 'Scan the sample' }}</button>
  <p class="mt-3 min-h-6 font-semibold" aria-live="polite">{{ count ? `Parle-G 800g added, quantity ${count}` : '' }}</p>
</template>
