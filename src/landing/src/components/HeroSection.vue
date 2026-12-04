<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowRight, Pause, Play } from 'lucide-vue-next';
import { LayoutGroup, m } from 'motion-v';
import CounterGoods from './CounterGoods.vue';
import ThermalPrinter from './ThermalPrinter.vue';
import WordMarker from './WordMarker.vue';
import { formatMoney } from '../lib/bill.ts';
import { tabKey, useReduced, useVisible } from '../lib/motion.ts';
import { trades } from '../lib/trades.ts';

const active = ref(0);
const marked = ref(0); // the word holding the highlight; -1 while it is on its way
const trade = computed(() => trades[active.value]!);

/* The counter moves to the next trade when the bar under the active tab fills up. Choosing a tab stops it; hovering only holds it (app.css). */
const counter = ref<HTMLElement | null>(null);
const visible = useVisible(counter);
const reduced = useReduced();
const playing = ref(true);
const choose = (i: number) => { active.value = i; playing.value = false; };
const onKey = (e: KeyboardEvent, i: number) => { const next = tabKey(e, i, trades.length); if (next !== null) choose(next); };

const plain = (p: number) => formatMoney(p).replace('₹', '');
const facts = ['GST invoices and credit notes', 'English, ગુજરાતી and हिन्दी', '58 mm and 80 mm printers', 'Phone, tablet or computer'];
</script>

<template>
  <section class="morning pt-[6.5rem]" aria-labelledby="hero-title">
    <div class="sun" aria-hidden="true" />
    <div class="wrap text-center">
      <h1 id="hero-title" class="hero-title rise relative mx-auto max-w-[15ch] sm:max-w-none">
        <span class="sm:block">One POS for your </span>
        <span><template v-for="(t, i) in trades" :key="t.id"><span class="marked" :class="{ on: marked === i }">{{ t.word }}</span>{{ [', ', ' or ', ''][i] }}</template></span>
        <WordMarker :active="active" @rest="marked = $event" />
      </h1>
      <p class="lede rise mx-auto mt-5 !max-w-none" style="animation-delay: 80ms">Take orders, print GST bills and see every void and discount.</p>
      <div class="rise mt-6 flex flex-col justify-center gap-3 sm:flex-row" style="animation-delay: 150ms">
        <a href="#demo" class="btn btn-leaf">Book a demo <ArrowRight :size="18" aria-hidden="true" /></a>
        <a href="#counter" class="btn btn-ink">Make a test bill</a>
      </div>
      <LayoutGroup id="hero">
        <div class="seg glass rise mt-6" style="animation-delay: 210ms">
          <div class="contents" role="tablist" aria-label="Show the counter for">
          <button v-for="(t, i) in trades" :id="`hero-${t.id}`" :key="t.id" type="button" role="tab" class="press" :aria-selected="active === i" aria-controls="hero-counter" :tabindex="active === i ? 0 : -1" @click="choose(i)" @keydown="onKey($event, i)">
            <m.span v-if="active === i" layout-id="hero-pill" class="seg-pill" :transition="{ type: 'spring', duration: 0.4, bounce: 0.15 }" /><span class="seg-label">{{ t.tab }}</span>
            <span v-if="active === i && playing && visible && !reduced" class="tab-time" aria-hidden="true" @animationend="active = (i + 1) % trades.length" />
          </button>
          </div>
          <button v-if="!reduced" type="button" class="press !grid w-11 place-items-center !px-0" :aria-label="playing ? 'Stop changing the business' : 'Change the business automatically'" @click="playing = !playing"><component :is="playing ? Pause : Play" :size="15" fill="currentColor" aria-hidden="true" /></button>
        </div>
      </LayoutGroup>
    </div>

    <!-- The counter: a billing screen, a phone and a printer standing on one edge. -->
    <div id="hero-counter" ref="counter" role="tabpanel" :aria-labelledby="`hero-${trade.id}`" class="wrap relative mt-6 flex items-end justify-center gap-4 md:gap-0">
      <CounterGoods v-for="side in (['left', 'right'] as const)" :key="side" :trade="trade.id" :side="side" :class="side" />
      <div v-for="(n, i) in trade.news" :key="trade.id + i" class="news glass" :class="i ? 'right' : 'left'" aria-hidden="true">
        <span class="grid size-10 place-items-center rounded-xl bg-pine text-gold"><component :is="n.icon" :size="19" /></span>
        <span><strong class="block leading-tight">{{ n.title }}</strong><span class="num text-sm">{{ n.note || formatMoney(trade.bill.totalPaise) }}</span></span>
      </div>
      <div class="set-down relative z-10 hidden w-[10.5rem] shrink-0 sm:block md:-mr-12 md:w-[9rem] lg:w-[10.5rem]" style="animation-delay: 420ms">
        <div class="handset"><div class="relative aspect-[780/1688] bg-p-canvas">
          <img v-for="(t, i) in trades" :key="t.id" :src="t.phone" :alt="active === i ? `SwiftHisab on a phone: ${t.alt}` : ''" width="780" height="1688" class="swap" :class="{ on: active === i }" :loading="i ? 'lazy' : 'eager'" />
        </div></div>
      </div>
      <div class="set-down hidden min-w-0 flex-1 md:block lg:max-w-[43rem]" style="animation-delay: 260ms">
        <div class="screen"><div class="relative aspect-[16/8.6] bg-p-canvas">
          <img v-for="(t, i) in trades" :key="t.id" :src="t.screen" :alt="active === i ? `SwiftHisab ${t.alt}` : ''" width="1440" height="900" class="swap" :class="{ on: active === i }" :loading="i ? 'lazy' : 'eager'" />
        </div></div>
        <div class="mx-auto h-5 w-44 bg-gradient-to-b from-[#0A1411] to-[#33463E]" aria-hidden="true" /><div class="mx-auto h-2 w-72 rounded-t-lg bg-[#1B2C25]" aria-hidden="true" />
      </div>
      <div class="set-down relative z-10 w-[17rem] shrink-0 sm:w-[15rem] md:-ml-20 md:w-[14rem] lg:-ml-14 lg:w-[15.5rem]" style="animation-delay: 520ms">
        <ThermalPrinter :job="trade.id">
          <p class="text-center text-sm font-bold uppercase">{{ trade.shop }}</p>
          <p class="text-center">{{ trade.place }}</p>
          <p class="my-2 border-t border-dashed border-neutral-500" />
          <p v-for="(l, i) in trade.bill.lines" :key="l.id" class="flex justify-between gap-2"><span class="truncate">{{ l.qty }}{{ trade.units[i] }} {{ l.name }}</span><span>{{ plain(l.grossPaise) }}</span></p>
          <p class="my-2 border-t border-dashed border-neutral-500" />
          <p class="flex justify-between"><span>CGST</span><span>{{ plain(trade.bill.cgstPaise) }}</span></p>
          <p class="flex justify-between"><span>SGST</span><span>{{ plain(trade.bill.sgstPaise) }}</span></p>
          <p class="mt-1 flex justify-between border-t border-neutral-900 pt-1 text-base font-bold"><span>TOTAL</span><span>{{ formatMoney(trade.bill.totalPaise) }}</span></p>
        </ThermalPrinter>
      </div>
    </div>
    <div class="counter-top on-dark text-on-pine">
      <ul class="wrap grid grid-cols-2 gap-x-6 gap-y-3 py-9 font-semibold sm:py-10 lg:flex lg:justify-between"><li v-for="f in facts" :key="f">{{ f }}</li></ul>
    </div>
  </section>
</template>
