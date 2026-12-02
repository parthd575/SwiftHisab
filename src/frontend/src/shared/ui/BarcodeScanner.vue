<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { CircleAlert, CircleCheck, Loader2 } from 'lucide-vue-next';
import Btn from './Btn.vue';
import Sheet from './Sheet.vue';
import { barcodeReader, repeatGuard } from '../lib/barcode.ts';
import { t, type Key } from '../i18n/index.ts';

/** Point the phone's camera at a barcode. It stays open, so a basket of goods can be scanned one after another. */
const props = defineProps<{ open: boolean; result?: { ok: boolean; text: string } | null }>();
const emit = defineEmits<{ close: []; code: [value: string] }>();

const video = ref<HTMLVideoElement>(), starting = ref(false), problem = ref<Key | null>(null);
let stream: MediaStream | null = null, timer = 0, run = 0;

function stop() {
  run++;
  clearTimeout(timer);
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
}

async function start() {
  stop();
  const mine = run;
  problem.value = null; starting.value = true;
  // Browsers only hand out the camera to https pages (and localhost).
  if (!navigator.mediaDevices?.getUserMedia) { problem.value = 'scan.insecure'; starting.value = false; return; }
  try {
    const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (mine !== run) { got.getTracks().forEach((track) => track.stop()); return; } // closed while the permission question was up
    stream = got;
    video.value!.srcObject = got;
    await video.value!.play();
    const reader = await barcodeReader();
    if (mine !== run) return;
    starting.value = false;
    const fresh = repeatGuard();
    const look = async () => {
      const found = await reader.detect(video.value!).catch(() => []); // a frame that is not ready yet is simply skipped
      if (mine !== run) return;
      const code = found[0]?.rawValue.trim();
      if (code && fresh(code)) { navigator.vibrate?.(60); emit('code', code); }
      if (mine === run) timer = window.setTimeout(look, 150);
    };
    void look();
  } catch (e) {
    if (mine !== run) return;
    stop();
    starting.value = false;
    const name = (e as DOMException)?.name;
    problem.value = name === 'NotAllowedError' ? 'scan.denied' : name === 'NotFoundError' ? 'scan.noCamera' : 'scan.failed';
  }
}

watch(() => props.open, (o) => (o ? void start() : stop()), { flush: 'post' });
onBeforeUnmount(stop);
</script>

<template>
  <Sheet :open="open" :title="t('scan.title')" @close="emit('close')">
    <div class="space-y-3">
      <div v-if="problem" class="flex flex-col items-center gap-3 rounded-card bg-sunk p-8 text-center" role="alert">
        <CircleAlert class="size-8 text-danger" aria-hidden="true" />
        <p>{{ t(problem) }}</p>
        <Btn v-if="problem !== 'scan.insecure'" @click="start">{{ t('common.retry') }}</Btn>
      </div>
      <div v-show="!problem" class="relative aspect-[4/3] max-h-[55dvh] w-full overflow-hidden rounded-card bg-black">
        <video ref="video" class="size-full object-cover" playsinline muted />
        <div v-if="starting" class="absolute inset-0 grid place-items-center text-white" :aria-label="t('common.loading')"><Loader2 class="size-8 animate-spin" aria-hidden="true" /></div>
        <div v-else class="pointer-events-none absolute inset-x-8 inset-y-1/4 rounded-2xl border-2 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/.35)]" aria-hidden="true" />
      </div>
      <p class="flex min-h-12 items-center justify-center gap-2 rounded-ctl px-3 text-center" role="status"
        :class="!result ? 'text-ink-2' : result.ok ? 'bg-ok-soft font-semibold text-ok' : 'bg-danger-soft font-semibold text-danger'">
        <component :is="result.ok ? CircleCheck : CircleAlert" v-if="result" class="size-5 shrink-0" aria-hidden="true" />
        <span class="min-w-0 break-words">{{ result?.text ?? (problem ? '' : t('scan.hint')) }}</span>
      </p>
      <slot />
      <Btn variant="primary" lg class="w-full" @click="emit('close')">{{ t('scan.done') }}</Btn>
    </div>
  </Sheet>
</template>
