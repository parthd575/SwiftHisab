<script setup lang="ts">
import { computed, ref } from 'vue';
import { AnimatePresence, m } from 'motion-v';
import { easeOut, tabKey } from '../lib/motion.ts';
import TiltFrame from './TiltFrame.vue';

// Each screen exists at counter size (1440 x 900) and phone size (780 x 1688), captured from the app with demo data.
const shots = [
  { id: 'dashboard', tab: 'Owner dashboard', src: '/shots/dashboard-light.jpg', phone: '/shots/phone-dashboard.jpg', alt: 'owner dashboard with net sales, trend and headline figures' },
  { id: 'floor', tab: 'Floor map', src: '/shots/floor.jpg', phone: '/shots/phone-floor.jpg', alt: 'floor map showing tables, their status and running totals' },
  { id: 'sell', tab: 'Kirana sell', src: '/shots/kirana-sell.jpg', phone: '/shots/phone-sell.jpg', alt: 'kirana sell screen with products and a bill in progress' },
  { id: 'jobs', tab: 'Garage jobs', src: '/shots/garage-board.jpg', phone: '/shots/phone-jobs.jpg', alt: 'garage jobs arranged by stage' },
  { id: 'print', tab: 'Print settings', src: '/shots/settings-printing.jpg', phone: '/shots/phone-print.jpg', alt: 'printing settings for bills and kitchen tickets' },
];
const active = ref(0);
const shot = computed(() => shots[active.value]!);
</script>

<template>
  <div>
    <div class="seg !grid w-full grid-cols-2 border !border-carbon-line !bg-carbon-2 sm:!inline-flex sm:w-auto" role="tablist" aria-label="Screens from the app">
      <button v-for="(s, i) in shots" :id="`shot-${s.id}`" :key="s.id" type="button" role="tab" :aria-selected="active === i" aria-controls="shot-panel" :tabindex="active === i ? 0 : -1" class="press last:col-span-2" :class="active === i ? '' : '!text-on-carbon'" @click="active = i" @keydown="active = tabKey($event, i, shots.length) ?? active"><span v-if="active === i" class="seg-pill" /><span class="seg-label">{{ s.tab }}</span></button>
    </div>
    <!-- Phones show the phone screen alone: a counter-sized screen would be unreadable there. -->
    <div id="shot-panel" role="tabpanel" :aria-labelledby="`shot-${shot.id}`" class="mt-6 grid items-center gap-6 sm:grid-cols-[1fr_11rem] lg:grid-cols-[1fr_15rem]">
      <TiltFrame class="hidden sm:block" :max="6" frame-class="on-light aspect-[16/10] overflow-hidden rounded-2xl border border-carbon-line bg-p-canvas shadow-[0_40px_70px_-35px_rgb(0_0_0/.8)]">
        <AnimatePresence mode="wait" :initial="false">
          <m.img :key="shot.id" :src="shot.src" :alt="`SwiftHisab ${shot.alt}`" width="1440" height="900" loading="lazy" decoding="async" class="h-full w-full object-cover object-top"
            :initial="{ opacity: 0, scale: 0.985 }" :animate="{ opacity: 1, scale: 1 }" :exit="{ opacity: 0 }" :transition="{ duration: 0.18, ease: easeOut }" />
        </AnimatePresence>
      </TiltFrame>
      <TiltFrame class="mx-auto w-full max-w-[17rem] sm:max-w-none" :max="12" frame-class="aspect-[780/1688] overflow-hidden rounded-[28px] border-[6px] border-ink bg-p-canvas shadow-[0_30px_50px_-25px_rgb(0_0_0/.8)]">
        <AnimatePresence mode="wait" :initial="false">
          <m.img :key="shot.id" :src="shot.phone" :alt="`SwiftHisab on a phone: ${shot.alt}`" width="780" height="1688" loading="lazy" decoding="async" class="h-full w-full object-cover object-top"
            :initial="{ opacity: 0 }" :animate="{ opacity: 1 }" :exit="{ opacity: 0 }" :transition="{ duration: 0.18, ease: easeOut }" />
        </AnimatePresence>
      </TiltFrame>
    </div>
  </div>
</template>
