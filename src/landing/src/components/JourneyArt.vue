<script setup lang="ts">
import { Check, Clock, QrCode, ShieldCheck } from 'lucide-vue-next';
import { billFor, formatMoney } from '../lib/bill.ts';

defineProps<{ step: number }>();
const bill = billFor({ paneer: 1, naan: 4, chaas: 2 });
const tax = bill.cgstPaise + bill.sgstPaise;
const hours = [14, 22, 38, 61, 74, 48, 30, 36, 52, 70, 86, 58];
</script>

<template>
  <div v-if="step === 0" class="handset w-full max-w-[17rem]"><div class="app !rounded-[24px]">
    <div class="app-bar"><strong class="text-base">Table 7</strong><span class="rounded-full bg-p-ok-soft px-2.5 py-0.5 text-xs font-semibold text-p-ok">Jain table</span></div>
    <ul class="px-4 py-2"><li v-for="l in bill.lines" :key="l.id" class="num flex justify-between border-b border-p-line py-3"><span>{{ l.qty }} × {{ l.name }}</span><span class="font-semibold">{{ formatMoney(l.grossPaise) }}</span></li></ul>
    <p class="mx-3 mb-3 mt-6 rounded-xl bg-p-accent py-3.5 text-center font-semibold text-white">Send to kitchen</p>
  </div></div>

  <div v-else-if="step === 1" class="app grid w-full max-w-[21rem] gap-2 p-3 shadow-float">
    <div v-for="[state, kot, station, age] in [['New', 'KOT 43', 'Drinks', '1 min'], ['Preparing', 'KOT 42', 'Tandoor', '4 min'], ['Ready', 'KOT 41', 'Kitchen', '14 min']]" :key="state" class="app-card flex items-center justify-between p-3.5" :class="state === 'Preparing' ? '!border-2 !border-p-accent' : ''">
      <p><strong class="block text-base">{{ kot }} · {{ station }}</strong><span class="text-p-ink-2">{{ state }}</span></p>
      <p class="flex items-center gap-1.5 font-semibold"><component :is="state === 'Ready' ? Check : Clock" :size="15" aria-hidden="true" />{{ age }}</p>
    </div>
  </div>

  <div v-else-if="step === 2" class="num w-full max-w-[21rem] rounded-2xl bg-white p-5 shadow-float">
    <p class="font-semibold text-ink-2">Bill total</p>
    <p class="font-display text-5xl font-bold tracking-tight">{{ formatMoney(bill.totalPaise) }}</p>
    <div class="mt-4 flex h-3 gap-1" aria-hidden="true"><span class="rounded-full bg-leaf" :style="{ flex: bill.taxablePaise }" /><span class="rounded-full bg-gold" :style="{ flex: tax }" /></div>
    <dl class="mt-4 grid gap-2">
      <div class="flex items-center gap-2"><span class="size-2.5 rounded-full bg-leaf" /><dt class="flex-1">Food and drink</dt><dd class="font-semibold">{{ formatMoney(bill.taxablePaise) }}</dd></div>
      <div class="flex items-center gap-2"><span class="size-2.5 rounded-full bg-gold" /><dt class="flex-1">GST, half CGST and half SGST</dt><dd class="font-semibold">{{ formatMoney(tax) }}</dd></div>
    </dl>
  </div>

  <div v-else-if="step === 3" class="w-full max-w-[21rem] rounded-2xl bg-white p-5 shadow-float">
    <p class="flex items-center gap-4"><span class="grid size-14 shrink-0 place-items-center rounded-2xl bg-mint text-paid"><QrCode :size="26" aria-hidden="true" /></span><span class="num"><span class="block text-ink-2">Table 7, UPI</span><strong class="font-display text-3xl">{{ formatMoney(bill.totalPaise) }}</strong></span></p>
    <p class="mt-4 flex items-center gap-2 rounded-xl bg-mint px-4 py-3 font-semibold text-paid"><Check :size="18" aria-hidden="true" />Payment recorded</p>
  </div>

  <div v-else class="app w-full max-w-[23rem] p-5 shadow-float">
    <p class="flex items-center justify-between"><strong>Net sales today</strong><span class="flex items-center gap-1 rounded-full bg-p-ok-soft px-2.5 py-1 text-xs font-semibold text-p-ok"><ShieldCheck :size="13" aria-hidden="true" />Audit verified</span></p>
    <p class="num mt-1 font-display text-5xl font-bold tracking-tight">₹43,870</p>
    <svg viewBox="0 0 320 90" class="mt-4 w-full" role="img" aria-label="Sample chart of sales by hour, peaking in the evening"><rect v-for="(h, n) in hours" :key="n" :x="n * 27" :y="90 - h" width="20" :height="h" rx="4" :fill="n === 10 ? '#2a78d6' : '#aecbf0'" /></svg>
    <p class="num mt-4 flex justify-between border-t border-p-line pt-3"><span>Table 7 paid by UPI</span><strong>+ {{ formatMoney(bill.totalPaise) }}</strong></p>
  </div>
</template>
