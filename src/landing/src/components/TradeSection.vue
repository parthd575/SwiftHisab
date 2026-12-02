<script setup lang="ts">
import { ref } from 'vue';
import { AnimatePresence, LayoutGroup, m } from 'motion-v';
import { ShoppingBasket, Utensils, Wrench } from 'lucide-vue-next';
import TradeFloor from './TradeFloor.vue';
import TradeScale from './TradeScale.vue';
import TradeJobs from './TradeJobs.vue';
import { easeOut, tabKey } from '../lib/motion.ts';

const trades = [
  { id: 'restaurant', tab: 'Café and restaurant', short: 'Café', icon: Utensils, copy: TradeFloor, tone: 'bg-pink',
    title: 'The floor is the home screen',
    body: 'Captains order from a phone. Every kitchen station gets its own ticket, and Jain or no onion-garlic requests print where the cook cannot miss them.',
    points: ['Table map with timers and running totals', 'Move a table or merge several into one bill', 'Kitchen display with New, Preparing and Ready'], hint: 'Tap a table to move it through service.' },
  { id: 'kirana', tab: 'Kirana store', short: 'Kirana', icon: ShoppingBasket, copy: TradeScale, tone: 'bg-yellow',
    title: 'Scan, weigh, charge or write it in the khata',
    body: 'Loose goods sell by weight, packed goods by barcode, and the phone camera works as the scanner.',
    points: ['Stock ledger with low-stock alerts', 'Customer credit with dues reports', 'Vendor orders, part receipts and payables'], hint: 'Drag the weight, then choose how the customer pays.' },
  { id: 'garage', tab: 'Garage', short: 'Garage', icon: Wrench, copy: TradeJobs, tone: 'bg-mint',
    title: 'Every vehicle has a stage and a history',
    body: 'Check a vehicle in, send an estimate, record approval, add labour and parts, then bill the job card.',
    points: ['Job board by stage, with late jobs flagged', 'Service history for each vehicle', 'Service-due list for calling customers back'], hint: 'Tap a job card to move it to the next stage.' },
] as const;
const active = ref(0);
</script>

<template>
  <section id="trades" class="section" aria-labelledby="trades-title">
    <div class="wrap">
      <h2 id="trades-title" class="max-w-3xl">Three kinds of business, each with its own screens</h2>
      <p class="lede mt-5">Billing, GST, payments, stock and staff are shared underneath. What opens after sign-in depends on what you run.</p>
      <LayoutGroup id="trades">
        <div class="seg mt-9 !grid w-full grid-cols-3 sm:!inline-flex sm:w-auto" role="tablist" aria-label="Business type">
          <button v-for="(t, i) in trades" :id="`tab-${t.id}`" :key="t.id" type="button" role="tab" :aria-selected="active === i" :aria-controls="`panel-${t.id}`" :tabindex="active === i ? 0 : -1" class="press" @click="active = i" @keydown="active = tabKey($event, i, trades.length) ?? active">
            <m.span v-if="active === i" layout-id="trade-pill" class="seg-pill" :transition="{ type: 'spring', duration: 0.4, bounce: 0.15 }" />
            <span class="seg-label flex-col !gap-1 py-2 text-center leading-tight sm:flex-row sm:!gap-2 sm:py-0"><component :is="t.icon" :size="17" aria-hidden="true" /><span class="sm:hidden">{{ t.short }}</span><span class="hidden sm:inline">{{ t.tab }}</span></span>
          </button>
        </div>
      </LayoutGroup>
      <div class="mt-6">
        <div v-for="(t, i) in trades" v-show="active === i" :id="`panel-${t.id}`" :key="t.id" role="tabpanel" :aria-labelledby="`tab-${t.id}`">
          <AnimatePresence :initial="false">
            <m.div v-if="active === i" class="grid overflow-hidden rounded-2xl border border-line bg-white lg:grid-cols-[.85fr_1.15fr]"
              :initial="{ opacity: 0, y: 10 }" :animate="{ opacity: 1, y: 0 }" :transition="{ duration: 0.28, ease: easeOut }">
              <div class="p-6 sm:p-10" :class="t.tone">
                <h3 class="!text-[2rem]">{{ t.title }}</h3>
                <p class="mt-4">{{ t.body }}</p>
                <ul class="mt-6 divide-y divide-ink/15 border-y border-ink/15"><li v-for="p in t.points" :key="p" class="py-3 font-semibold">{{ p }}</li></ul>
                <p class="mt-6 text-[.9375rem]">{{ t.hint }}</p>
              </div>
              <div class="min-w-0 bg-p-canvas p-3 sm:p-6"><component :is="t.copy" /></div>
            </m.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  </section>
</template>
