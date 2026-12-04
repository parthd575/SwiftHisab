<script setup lang="ts">
import { computed, ref } from 'vue';
import { Download } from 'lucide-vue-next';

/** Report names are the app's own. Each row is [label, figure, length of its bar]. */
type Report = [title: string, rows: [string, string, number][]];
const reports: Record<string, Report[]> = {
  Restaurant: [
    ['Item-wise sales', [['Paneer Tikka', '₹10,920', 1], ['Dal Khichdi', '₹6,840', 0.63], ['Cold Coffee', '₹4,340', 0.4]]],
    ['Table performance', [['Table 7', '₹6,480', 1], ['Table 3', '₹5,210', 0.8], ['Table 1', '₹3,940', 0.61]]],
    ['Kitchen speed', [['Kitchen', '14 min', 1], ['Tandoor', '11 min', 0.79], ['Drinks', '4 min', 0.29]]],
    ['Voided items', [['Paneer Tikka', '₹260', 1], ['Dal Khichdi', '₹180', 0.69], ['Butter Naan', '₹55', 0.21]]],
  ],
  Kirana: [
    ['Item-wise profit', [['Basmati Rice', '₹2,150', 1], ['Toor Dal', '₹1,480', 0.69], ['Parle-G 800g', '₹640', 0.3]]],
    ['Reorder list', [['Sugar', '6 kg left', 0.6], ['Butter 100g', '4 left', 0.4], ['Handwash', '2 left', 0.2]]],
    ['Slow-moving stock', [['Floor cleaner', '41 days', 1], ['Agarbatti', '36 days', 0.88], ['Shoe polish', '29 days', 0.71]]],
    ['Customer dues', [['Customer A', '₹1,240', 1], ['Customer B', '₹860', 0.69], ['Customer C', '₹535', 0.43]]],
  ],
  Garage: [
    ['Labour vs parts', [['Labour', '₹38,500', 1], ['Parts', '₹27,300', 0.71], ['Parts margin', '₹6,120', 0.16]]],
    ['Parts used', [['Engine oil 1L', '46', 1], ['Oil filter', '31', 0.67], ['Brake pads', '18', 0.39]]],
    ['Service-wise sales', [['General service', '₹24,000', 1], ['AC service', '₹9,600', 0.4], ['Wheel alignment', '₹5,400', 0.23]]],
    ['Service due', [['Honda City', '190 days', 1], ['Swift VXi', '182 days', 0.96], ['Activa 6G', '171 days', 0.9]]],
  ],
};
const kinds = Object.keys(reports);
const kind = ref(kinds[0]!);
const open = ref(0);
const pick = (k: string) => { kind.value = k; open.value = 0; };
const current = computed(() => reports[kind.value]![open.value]!);
const csv = computed(() => 'data:text/csv;charset=utf-8,' + encodeURIComponent('﻿' + [[current.value[0], 'Sample'], ...current.value[1]].map((r) => `"${r[0]}","${r[1]}"`).join('\n') + '\n'));
</script>

<template>
  <h3>Reports your accountant will take</h3>
  <p class="mt-2 text-on-pine-2">Date ranges, totals, CSV and A4 printing, with a <span class="whitespace-nowrap">GSTR-1</span> export.</p>
  <div class="mt-5 flex flex-wrap items-center justify-between gap-3">
    <div class="seg !bg-white/10" role="group" aria-label="Business type for reports">
      <button v-for="k in kinds" :key="k" type="button" class="press !px-3 aria-[pressed=false]:!text-on-pine-2" :aria-pressed="kind === k" @click="pick(k)"><span v-if="kind === k" class="seg-pill" /><span class="seg-label">{{ k }}</span></button>
    </div>
    <a :href="csv" :download="`sample-${current[0].toLowerCase().replaceAll(' ', '-')}.csv`" class="btn btn-gold !min-h-11 !px-4 max-sm:w-full" :aria-label="`Download ${current[0]} as a sample CSV`"><Download :size="17" aria-hidden="true" />CSV</a>
  </div>
  <div :key="kind" class="wallet on-light mt-5">
    <div v-for="([title, rows], i) in reports[kind]" :key="title" class="wallet-card" :class="{ open: open === i }" :style="{ '--i': i, '--down': i > open ? 1 : 0 }">
      <button type="button" class="wallet-top" :aria-expanded="open === i" :aria-controls="`report-${i}`" @click="open = i"><span>{{ title }}</span><span class="num wallet-peek" aria-hidden="true">{{ rows[0]![1] }}</span></button>
      <dl :id="`report-${i}`" class="px-5" :inert="open !== i">
        <div v-for="([label, figure, size], n) in rows" :key="label" class="pt-2"><div class="flex justify-between gap-3"><dt>{{ label }}</dt><dd class="num font-semibold">{{ figure }}</dd></div><span class="wallet-bar" :style="{ '--size': size, '--n': n }" aria-hidden="true" /></div>
      </dl>
    </div>
  </div>
</template>
