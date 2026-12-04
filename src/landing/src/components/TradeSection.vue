<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Check, ShoppingBasket, Utensils, Wrench } from 'lucide-vue-next';
import TradeFloor from './TradeFloor.vue';
import TradeScale from './TradeScale.vue';
import TradeJobs from './TradeJobs.vue';

const trades = [
  { id: 'restaurant', icon: Utensils, copy: TradeFloor, tone: 'tone-apricot',
    title: 'Café and restaurant',
    body: 'Captains order from a phone. Every kitchen station gets its own ticket, and Jain or no onion-garlic requests print where the cook cannot miss them.',
    points: ['Table map with timers and running totals', 'Move a table or merge several into one bill', 'Kitchen display with New, Preparing and Ready'], hint: 'Tap a table to move it through service.' },
  { id: 'kirana', icon: ShoppingBasket, copy: TradeScale, tone: 'tone-butter',
    title: 'Kirana store',
    body: 'Loose goods sell by weight, packed goods by barcode, and the phone camera works as the scanner.',
    points: ['Stock ledger with low-stock alerts', 'Customer credit with dues reports', 'Vendor orders, part receipts and payables'], hint: 'Drag the weight, then choose how the customer pays.' },
  { id: 'garage', icon: Wrench, copy: TradeJobs, tone: 'tone-mint',
    title: 'Garage',
    body: 'Check a vehicle in, send an estimate, record approval, add labour and parts, then bill the job card.',
    points: ['Job board by stage, with late jobs flagged', 'Service history for each vehicle', 'Service-due list for calling customers back'], hint: 'Tap a job card to move it to the next stage.' },
] as const;

/* The panels stack with CSS sticky. GSAP only lets the covered one sink back a little. */
const list = ref<HTMLElement | null>(null);
let cleanup: (() => void) | undefined;
onMounted(() => {
  const near = new IntersectionObserver(async ([e]) => {
    if (!e!.isIntersecting) return;
    near.disconnect();
    const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
    if (!list.value) return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px) and (min-height: 780px) and (prefers-reduced-motion: no-preference)', () => {
      const items = [...list.value!.children] as HTMLElement[];
      items.slice(0, -1).forEach((item, i) => gsap.to(item.firstElementChild, { scale: 0.94, ease: 'none', scrollTrigger: { trigger: items[i + 1], start: 'top 95%', end: 'top 12%', scrub: true } }));
    });
    cleanup = () => mm.revert();
  }, { rootMargin: '600px 0px' });
  near.observe(list.value!);
  cleanup = () => near.disconnect();
});
onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <section id="trades" class="section" aria-labelledby="trades-title">
    <div class="wrap">
      <h2 id="trades-title" class="mx-auto max-w-4xl text-center">Three businesses, <em>each with its own screens</em></h2>
      <p class="lede mx-auto mt-5 text-center">Billing, GST, stock and staff work the same way underneath.</p>
      <ul ref="list" class="stack mt-12 grid gap-6">
        <li v-for="(t, i) in trades" :key="t.id" :style="{ '--i': i }">
          <article class="grid origin-top overflow-hidden rounded-[32px] shadow-float lg:min-h-[36rem] lg:grid-cols-[.8fr_1.2fr]" :class="t.tone">
            <div class="flex flex-col p-6 sm:p-10">
              <span class="grid size-14 place-items-center rounded-2xl bg-pine text-gold" aria-hidden="true"><component :is="t.icon" :size="26" /></span>
              <h3 class="mt-6 !text-[2.5rem] !tracking-[-.03em]">{{ t.title }}</h3>
              <p class="mt-3 text-lg">{{ t.body }}</p>
              <ul class="mt-6 grid gap-3"><li v-for="p in t.points" :key="p" class="flex gap-3 font-semibold"><Check :size="20" class="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />{{ p }}</li></ul>
            </div>
            <div class="flex min-w-0 flex-col justify-center p-3 pt-0 sm:p-6 lg:pl-0">
              <div class="rounded-[22px] bg-p-canvas p-3 shadow-soft sm:p-6"><component :is="t.copy" /><p class="mt-4 text-[.9375rem] text-p-ink-2">{{ t.hint }}</p></div>
            </div>
          </article>
        </li>
      </ul>
    </div>
  </section>
</template>
