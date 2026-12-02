<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { Check, Clock, ShieldCheck } from 'lucide-vue-next';
import { billFor, formatMoney } from '../lib/bill.ts';

const bill = billFor({ paneer: 1, naan: 4, chaas: 2 });
const steps = [
  { title: 'The captain takes it at the table', body: 'Dishes, add-ons and dietary requests go in on a phone. A table can be marked Jain in one tap.' },
  { title: 'Each station gets only its part', body: 'The order splits into tickets for the tandoor and the drinks counter, with courses held until you fire them.' },
  { title: 'The kitchen works from the board', body: 'Tickets move from New to Preparing to Ready, and turn urgent as they age.' },
  { title: 'The bill adds up on its own', body: 'CGST and SGST on every line, a gap-free invoice number, and a UPI code to scan.' },
  { title: 'The owner sees it from anywhere', body: 'Sales, payment mix and the hour it happened, next to every void and discount.' },
];

const section = ref<HTMLElement | null>(null);
const pinned = ref(false); // stacked by default: server render, phones and reduced motion
const active = ref(0);
const rail = ref<HTMLElement | null>(null);
let cleanup: (() => void) | undefined;
let jump: ((i: number) => void) | undefined;

onMounted(() => {
  // GSAP is fetched only when the section is getting close.
  const near = new IntersectionObserver(async ([e]) => {
    if (!e!.isIntersecting) return;
    near.disconnect();
    const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)', () => {
      pinned.value = true;
      let trigger: InstanceType<typeof ScrollTrigger> | undefined;
      void nextTick(() => {
        trigger = ScrollTrigger.create({
          trigger: section.value, start: 'top top', end: () => `+=${innerHeight * 2.6}`, pin: true, invalidateOnRefresh: true,
          onUpdate: (self) => {
            active.value = Math.min(steps.length - 1, Math.floor(self.progress * steps.length));
            if (rail.value) rail.value.style.transform = `scaleY(${self.progress})`;
          },
        });
        jump = (i) => scrollTo({ top: trigger!.start + ((i + 0.5) / steps.length) * (trigger!.end - trigger!.start), behavior: 'smooth' });
      });
      return () => { trigger?.kill(); pinned.value = false; jump = undefined; };
    });
    cleanup = () => mm.revert();
  }, { rootMargin: '900px 0px' });
  near.observe(section.value!);
  cleanup = () => near.disconnect();
});
onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <div id="order" class="border-y border-line bg-white">
    <section ref="section" :class="pinned ? 'flex h-screen flex-col justify-center overflow-hidden pt-16' : 'section'" aria-labelledby="order-title">
      <div class="wrap">
        <!-- Pinned: heading and steps share the left column, so the picture gets the whole height of the screen. -->
        <div :class="pinned ? 'grid grid-cols-[1fr_1.6fr] items-center gap-10 xl:gap-14' : ''">
          <div>
          <h2 id="order-title" :class="pinned ? '!text-4xl xl:!text-5xl' : 'max-w-3xl'">Follow table 7 from order to owner</h2>
          <ol v-if="pinned" class="relative mt-8 pl-6">
            <span class="absolute inset-y-0 left-0 w-0.5 bg-line" aria-hidden="true"><span ref="rail" class="absolute inset-0 origin-top scale-y-0 bg-blue" /></span>
            <li v-for="(s, i) in steps" :key="s.title">
              <button type="button" class="block w-full py-2 text-left xl:py-2.5" :aria-current="active === i ? 'step' : undefined" @click="jump?.(i)">
                <span class="block font-display text-xl font-semibold xl:text-2xl transition-colors duration-200" :class="active === i ? 'text-ink' : 'text-ink-2'">{{ s.title }}</span>
                <span class="grid transition-[grid-template-rows,opacity] duration-300 ease-out-strong" :class="active === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"><span class="overflow-hidden text-ink-2"><span class="block pt-1">{{ s.body }}</span></span></span>
              </button>
            </li>
          </ol>
          </div>

          <ol :class="pinned ? 'art-large relative h-[min(38rem,calc(100vh-9rem))]' : 'mt-12 grid gap-12 md:grid-cols-2'">
            <li v-for="(s, i) in steps" :key="s.title" :class="pinned ? ['absolute inset-0 transition-[opacity,transform,visibility] duration-500 ease-out-strong', active === i ? 'visible translate-y-0 opacity-100' : ['invisible opacity-0', i < active ? '-translate-y-8 scale-[.97]' : 'translate-y-10']] : i === 4 ? 'md:col-span-2' : ''">
              <div v-if="!pinned" class="mb-4"><h3>{{ s.title }}</h3><p class="mt-2 text-ink-2">{{ s.body }}</p></div>
              <div class="grid min-h-72 grid-cols-[minmax(0,1fr)] place-items-center rounded-2xl p-5 sm:p-8" :class="[pinned ? 'h-full' : '', ['bg-pink', 'bg-yellow', 'bg-mint', 'bg-carbon', 'bg-carbon'][i]]">
                <!-- 1 captain phone -->
                <div v-if="i === 0" class="art app w-full max-w-[17rem] !rounded-[28px] border-[6px] border-ink">
                  <div class="app-bar"><strong>Table 7</strong><span class="rounded-full bg-p-ok-soft px-2 py-0.5 text-xs font-semibold text-p-ok">Jain table</span></div>
                  <ul class="px-4 py-2"><li v-for="l in bill.lines" :key="l.id" class="num flex justify-between border-b border-p-line py-2.5"><span>{{ l.qty }} × {{ l.name }}</span><span>{{ formatMoney(l.grossPaise) }}</span></li></ul>
                  <p class="mx-3 mb-3 rounded-[10px] bg-p-accent py-3 text-center font-semibold text-white">Send to kitchen</p>
                </div>
                <!-- 2 station tickets -->
                <div v-else-if="i === 1" class="art grid w-full max-w-md grid-cols-2 gap-4">
                  <div class="slip torn -rotate-2 p-4 shadow-lg"><p class="font-bold">TANDOOR</p><p>KOT 42 · T7</p><p class="mt-3 font-bold">1 × Paneer Tikka</p><p class="font-bold">4 × Butter Naan</p><p class="mt-3 border-2 border-black px-1 text-center font-bold">JAIN</p></div>
                  <div class="slip torn mt-8 rotate-2 p-4 shadow-lg"><p class="font-bold">DRINKS</p><p>KOT 43 · T7</p><p class="mt-3 font-bold">2 × Masala Chaas</p><p class="mt-3 border-2 border-black px-1 text-center font-bold">JAIN</p></div>
                </div>
                <!-- 3 kitchen board -->
                <div v-else-if="i === 2" class="art app grid w-full max-w-lg grid-cols-3 gap-2 p-3 lg:min-h-56 lg:content-center lg:p-5">
                  <div v-for="col in [['New', 'KOT 43', 'Drinks', '1 min'], ['Preparing', 'KOT 42', 'Tandoor', '9 min'], ['Ready', 'KOT 41', 'Kitchen', '14 min']]" :key="col[0]">
                    <p class="pb-2 font-semibold">{{ col[0] }}</p>
                    <div class="app-card p-2.5" :class="col[0] === 'Preparing' ? '!border-2 !border-p-accent' : ''"><p class="font-bold">{{ col[1] }}</p><p class="text-p-ink-2">{{ col[2] }}</p><p class="mt-3 flex items-center gap-1 font-semibold"><component :is="col[0] === 'Ready' ? Check : Clock" :size="13" aria-hidden="true" />{{ col[3] }}</p></div>
                  </div>
                </div>
                <!-- 4 bill -->
                <div v-else-if="i === 3" class="art slip torn w-full max-w-[19rem] p-5">
                  <p class="text-center text-sm font-bold">DEMO CAFÉ</p><p class="text-center">TAX INVOICE · SBR2627-000142</p>
                  <p class="my-2 border-t border-dashed border-neutral-500" />
                  <p v-for="l in bill.lines" :key="l.id" class="flex justify-between"><span>{{ l.qty }} {{ l.name }}</span><span>{{ formatMoney(l.grossPaise) }}</span></p>
                  <p class="my-2 border-t border-dashed border-neutral-500" />
                  <p class="flex justify-between"><span>CGST 2.5%</span><span>{{ formatMoney(bill.cgstPaise) }}</span></p>
                  <p class="flex justify-between"><span>SGST 2.5%</span><span>{{ formatMoney(bill.sgstPaise) }}</span></p>
                  <p class="flex justify-between text-sm font-bold"><span>TOTAL</span><span>{{ formatMoney(bill.totalPaise) }}</span></p>
                </div>
                <!-- 5 owner -->
                <div v-else class="art app w-full max-w-md p-4">
                  <p class="flex items-center justify-between"><strong>Net sales today</strong><span class="flex items-center gap-1 rounded-full bg-p-ok-soft px-2 py-0.5 text-xs font-semibold text-p-ok"><ShieldCheck :size="13" aria-hidden="true" />Audit verified</span></p>
                  <p class="num mt-1 font-display text-5xl font-bold">₹43,870</p>
                  <svg viewBox="0 0 320 90" class="mt-3 w-full" role="img" aria-label="Sample chart of sales by hour, peaking in the evening">
                    <rect v-for="(h, n) in [14, 22, 38, 61, 74, 48, 30, 36, 52, 70, 86, 58]" :key="n" :x="n * 27" :y="90 - h" width="20" :height="h" rx="3" :fill="n === 10 ? '#2a78d6' : '#aecbf0'" />
                  </svg>
                  <p class="num mt-3 flex justify-between border-t border-p-line pt-3"><span>Table 7 paid by UPI</span><strong>+ {{ formatMoney(bill.totalPaise) }}</strong></p>
                </div>
              </div>
            </li>
          </ol>
        </div>
      </div>
    </section>
  </div>
</template>
