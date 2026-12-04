<script setup lang="ts">
import { computed, ref } from 'vue';
import { BookOpen, Check, IndianRupee, QrCode } from 'lucide-vue-next';
import { computeInvoice, formatQty } from '@pos/shared';
import { formatMoney } from '../lib/bill.ts';

const goods = [{ id: 'dal', name: 'Toor Dal', paise: 16000 }, { id: 'rice', name: 'Basmati Rice', paise: 9000 }, { id: 'sugar', name: 'Sugar', paise: 4500 }];
const pick = ref(0);
const kg = ref(1.25);
const done = ref('');
const khata = ref(124000);
const item = computed(() => goods[pick.value]!);
// MRP-style retail prices include tax.
const bill = computed(() => computeInvoice({ lines: [{ id: item.value.id, name: item.value.name, qty: kg.value, unitPricePaise: item.value.paise, gstRateBps: 500, hsnSac: '0713' }], pricesIncludeTax: true, taxMode: 'regular' }));
function charge(how: 'Cash' | 'UPI' | 'Khata') {
  if (how === 'Khata') { khata.value += bill.value.totalPaise; done.value = `Added to Meena's khata. She owes ${formatMoney(khata.value)}.`; }
  else done.value = `${how} payment of ${formatMoney(bill.value.totalPaise)} recorded.`;
}
const clear = () => (done.value = '');
</script>

<template>
  <div class="app !rounded-none !bg-transparent">
    <div class="flex flex-wrap gap-2" role="group" aria-label="Product">
      <button v-for="(g, i) in goods" :key="g.id" type="button" class="press app-card min-h-14 flex-1 px-3 py-2 text-left" :class="pick === i ? '!border-p-accent !bg-p-accent-soft' : ''" :aria-pressed="pick === i" @click="pick = i; clear()">
        <span class="block font-semibold">{{ g.name }}</span><span class="num text-p-ink-2">{{ formatMoney(g.paise) }}/kg</span>
      </button>
    </div>
    <div class="app-card mt-3 p-4 sm:p-5">
      <div class="flex items-end justify-between gap-3">
        <p class="num font-display text-6xl font-bold leading-none sm:text-7xl">{{ formatQty(kg) }}<span class="ml-1 text-2xl text-p-ink-2">kg</span></p>
        <p class="num text-right font-display text-4xl font-bold text-p-accent">{{ formatMoney(bill.totalPaise) }}</p>
      </div>
      <label class="mt-5 block font-semibold" for="weight">Weight on the scale</label>
      <input id="weight" v-model.number="kg" type="range" min="0.25" max="5" step="0.25" class="h-11 w-full accent-[#A16207]" :aria-valuetext="`${formatQty(kg)} kilograms`" @input="clear" />
      <p class="num text-p-ink-2">Includes GST of {{ formatMoney(bill.cgstPaise + bill.sgstPaise) }}</p>
    </div>
    <div class="mt-3 grid grid-cols-3 gap-2">
      <button type="button" class="btn bg-p-accent !px-2 text-white" @click="charge('Cash')"><IndianRupee :size="16" aria-hidden="true" />Cash</button>
      <button type="button" class="btn app-card !rounded-[14px] !px-2" @click="charge('UPI')"><QrCode :size="16" aria-hidden="true" />UPI</button>
      <button type="button" class="btn app-card !rounded-[14px] !px-2" @click="charge('Khata')"><BookOpen :size="16" aria-hidden="true" />Khata</button>
    </div>
    <p class="mt-3 flex min-h-12 items-center gap-2 rounded-xl px-3" :class="done ? 'bg-p-ok-soft font-semibold text-p-ok' : 'text-p-ink-2'" aria-live="polite"><Check v-if="done" :size="16" class="shrink-0" aria-hidden="true" />{{ done || `Meena Ben owes ${formatMoney(khata)} on khata.` }}</p>
  </div>
</template>
