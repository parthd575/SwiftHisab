<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import DeviceArt from './DeviceArt.vue';
import { useReduced, useVisible } from '../lib/motion.ts';

/* Each row is one hand-over: the left device does something, SwiftHisab passes it on, the right device acts on it. */
const rows = [
  [{ kind: 'phone', name: 'Phone', note: 'Take orders at the table' }, { kind: 'tablet', name: 'Tablet', note: 'Run the kitchen display' }],
  [{ kind: 'computer', name: 'Computer', note: 'Bill with the keyboard' }, { kind: 'printer', name: 'Thermal printer', note: '58 mm or 80 mm paper' }],
  [{ kind: 'camera', name: 'Phone camera', note: 'Reads product barcodes' }, { kind: 'upi', name: 'UPI code', note: 'On the screen and the bill' }],
] as const;
const tones = ['tone-apricot', 'tone-butter', 'tone-mint'];
const wires = [88, 284, 480].map((y) => [`M0 ${y}C90 ${y} 70 284 160 284`, `M160 284C250 284 230 ${y} 320 ${y}`]);

const root = ref<HTMLElement | null>(null);
const visible = useVisible(root);
const reduced = useReduced();
const row = ref(-1);
const held = ref(false); // the mouse is on a device: stay with its row
let timer: ReturnType<typeof setInterval> | undefined;
watch([visible, reduced, held], () => {
  clearInterval(timer);
  if (!visible.value || reduced.value) { row.value = -1; return; }
  if (row.value < 0) row.value = 0;
  if (!held.value) timer = setInterval(() => (row.value = (row.value + 1) % rows.length), 4200);
});
onBeforeUnmount(() => clearInterval(timer));
function hold(e: PointerEvent, i: number) { if (e.pointerType === 'mouse' && !reduced.value) { held.value = true; row.value = i; } }
</script>

<template>
  <section id="devices" class="section bg-white" aria-labelledby="devices-title">
    <div class="wrap">
      <h2 id="devices-title" class="mx-auto max-w-4xl text-center">Works on the devices <em>you already have</em></h2>
      <p class="lede mx-auto mt-5 text-center">Open it in a browser and sign in. Printing uses the device’s own print dialog.</p>
      <div ref="root" class="relative mt-12">
        <ul class="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-[1fr_12rem_1fr] lg:gap-x-0 xl:grid-cols-[1fr_20rem_1fr]" @pointerleave="held = false">
          <template v-for="(pair, i) in rows" :key="i">
            <li v-for="(d, s) in pair" :key="d.kind" class="device" :class="[tones[i], s ? 'to lg:col-start-3' : '', { act: row === i }]" @pointerenter="hold($event, i)">
              <span class="min-w-0 flex-1"><strong class="block font-display text-xl font-semibold leading-tight tracking-tight xl:text-2xl">{{ d.name }}</strong><span class="mt-1 block text-ink-2">{{ d.note }}</span></span>
              <DeviceArt :kind="d.kind" />
            </li>
          </template>
        </ul>
        <div class="pointer-events-none absolute inset-y-0 left-1/2 hidden w-48 -translate-x-1/2 lg:block xl:w-80" aria-hidden="true">
          <svg viewBox="0 0 320 568" preserveAspectRatio="none" class="absolute inset-0 h-full w-full">
            <path v-for="d in wires.flat()" :key="d" :d="d" class="wire" />
            <template v-if="row >= 0"><path v-for="(d, s) in wires[row]" :key="`${row}${s}`" :d="d" pathLength="1" class="parcel" :class="{ to: s }" /></template>
          </svg>
          <div class="absolute left-1/2 top-1/2 size-28 -translate-x-1/2 -translate-y-1/2 xl:size-36">
            <span v-if="row >= 0" :key="row" class="ripple" />
            <span :key="`h${row}`" class="ledger hub grid size-full place-items-center overflow-hidden rounded-[30%] shadow-float" :class="{ thump: row >= 0 }">
              <svg viewBox="14 11 36 44" class="h-1/2"><path d="M18 15h28v36l-5-4-5 4-4-4-4 4-5-4-5 4z" fill="#FFC22E" /><path d="M25 25h14M25 33h14" stroke="#0B3327" stroke-width="4" stroke-linecap="round" /></svg>
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
