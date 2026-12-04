<script setup lang="ts">
import { computed, ref } from 'vue';
import { m } from 'motion-v';
import ThermalPrinter from './ThermalPrinter.vue';
import { computeInvoice, formatInvoiceNumber } from '@pos/shared';
import { formatMoney, toLines } from '../lib/bill.ts';

const inclusive = ref(false);
const composition = ref(false);
const service = ref(false);
const discount = ref(false);
const paper = ref<58 | 80>(80);
const options = [
  { model: inclusive, label: 'Menu prices include tax', note: 'GST is worked out from inside the price.' },
  { model: composition, label: 'Composition scheme', note: 'Prints a bill of supply with no tax shown.' },
  { model: discount, label: '10% discount', note: 'In the app this asks for a manager PIN.' },
  { model: service, label: '5% service charge', note: 'Off unless chosen for that bill.' },
];
const bill = computed(() => computeInvoice({ lines: toLines({ paneer: 1, khichdi: 2, coffee: 2, naan: 3 }), pricesIncludeTax: inclusive.value, taxMode: composition.value ? 'composition' : 'regular', discount: discount.value ? { type: 'percent', bps: 1000 } : null, serviceChargeBps: service.value ? 500 : 0 }));
const number = computed(() => formatInvoiceNumber(composition.value ? 'bill_of_supply' : 'tax_invoice', 'SBR', '2627', 142));
// Any change reprints the bill.
const job = computed(() => [inclusive, composition, service, discount, paper].map((r) => Number(r.value)).join('-'));
const money = (p: number) => formatMoney(p).replace('₹', '');
</script>

<template>
  <section id="gst" class="section" aria-labelledby="gst-title">
    <div class="wrap grid items-center gap-12 lg:grid-cols-[1fr_1fr] lg:gap-20">
      <div>
        <h2 id="gst-title">Change a GST setting, <em>reprint the bill</em></h2>
        <p class="lede mt-5">The same tax code runs here and inside SwiftHisab, so the total on screen is the total on paper.</p>
        <ul class="mt-9 border-t border-line">
          <li v-for="o in options" :key="o.label" class="border-b border-line">
            <button type="button" role="switch" :aria-checked="o.model.value" class="flex min-h-[4.5rem] w-full items-center justify-between gap-4 py-3 text-left" @click="o.model.value = !o.model.value">
              <span><span class="block font-semibold">{{ o.label }}</span><span class="block text-[.9375rem] text-ink-2">{{ o.note }}</span></span>
              <span class="relative h-8 w-14 shrink-0 rounded-full transition-colors duration-200" :class="o.model.value ? 'bg-leaf' : 'bg-[#76877F]'" aria-hidden="true"><span class="absolute left-1 top-1 size-6 rounded-full bg-white transition-transform duration-200 ease-out-strong" :class="o.model.value ? 'translate-x-6' : ''" /></span>
            </button>
          </li>
        </ul>
        <div class="mt-6 flex flex-wrap items-center gap-3">
          <span id="paper-label" class="font-semibold">Thermal paper</span>
          <div class="seg" role="group" aria-labelledby="paper-label">
            <button v-for="w in [58, 80] as const" :key="w" type="button" class="press" :aria-pressed="paper === w" @click="paper = w"><span v-if="paper === w" class="seg-pill" /><span class="seg-label">{{ w }} mm</span></button>
          </div>
        </div>
      </div>

      <div class="tone-butter flex items-end lg:min-h-[40rem] justify-center rounded-[32px] px-4 pb-10 pt-8 sm:pb-12">
        <m.div class="w-full" :initial="false" :animate="{ maxWidth: paper === 80 ? '24rem' : '18.5rem' }" :transition="{ type: 'spring', duration: 0.5, bounce: 0.1 }">
          <ThermalPrinter :job="job">
          <p class="text-center text-base font-bold">DEMO CAFÉ</p>
          <p class="text-center">Satellite, Ahmedabad</p>
          <p class="mt-2 text-center font-bold">{{ composition ? 'BILL OF SUPPLY' : 'TAX INVOICE' }}</p>
          <p class="text-center">No. {{ number }}</p>
          <p v-if="composition" class="mt-1 text-center">Composition taxable person, not eligible to collect tax on supplies</p>
          <p class="my-2 border-t border-dashed border-neutral-500" />
          <p v-for="l in bill.lines" :key="l.id" class="flex justify-between gap-2"><span>{{ l.qty }} × {{ l.name }}</span><span class="num">{{ money(l.grossPaise) }}</span></p>
          <p class="my-2 border-t border-dashed border-neutral-500" />
          <div class="num">
            <p v-if="inclusive && !composition" class="flex justify-between"><span>Value before tax</span><span>{{ money(bill.grossPaise) }}</span></p>
            <p v-if="discount" class="flex justify-between"><span>Discount 10%</span><span>−{{ money(bill.discountPaise) }}</span></p>
            <p v-if="service" class="flex justify-between"><span>Service charge 5%</span><span>{{ money(bill.serviceChargePaise) }}</span></p>
            <template v-if="!composition">
              <p class="flex justify-between"><span>Taxable value</span><span>{{ money(bill.taxablePaise) }}</span></p>
              <p class="flex justify-between"><span>CGST 2.5%</span><span>{{ money(bill.cgstPaise) }}</span></p>
              <p class="flex justify-between"><span>SGST 2.5%</span><span>{{ money(bill.sgstPaise) }}</span></p>
            </template>
            <p class="flex justify-between"><span>Round off</span><span>{{ money(bill.roundOffPaise) }}</span></p>
            <p class="mt-1 flex justify-between border-t border-neutral-900 pt-1 text-lg font-bold" aria-live="polite"><span>TOTAL</span><span>{{ formatMoney(bill.totalPaise) }}</span></p>
          </div>
          <p class="mt-3 text-center">Sample bill for this demo</p>
          </ThermalPrinter>
        </m.div>
      </div>
    </div>
  </section>
</template>
