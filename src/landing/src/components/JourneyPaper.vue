<script setup lang="ts">
import { billFor, formatMoney } from '../lib/bill.ts';

/** One slip from the roll: 0 and 1 are kitchen tickets, 2 is the bill, 3 is its payment code. */
defineProps<{ part: number }>();
const bill = billFor({ paneer: 1, naan: 4, chaas: 2 });
const tickets = [
  { no: 42, station: 'TANDOOR', lines: ['1 × Paneer Tikka', '4 × Butter Naan'] },
  { no: 43, station: 'DRINKS', lines: ['2 × Masala Chaas'] },
];
// A drawn stand-in for a payment code: three finder squares and filler. It is not scannable on purpose.
const N = 21;
const finder = (x: number, y: number) => [[0, 0], [N - 7, 0], [0, N - 7]].some(([a, b]) => x >= a! && x < a! + 7 && y >= b! && y < b! + 7);
const cells = Array.from({ length: N * N }, (_, i) => ({ x: i % N, y: Math.floor(i / N) })).filter(({ x, y }) => !finder(x, y) && (x * 7 + y * 13 + ((x * y) % 5) * 3) % 5 < 2);
</script>

<template>
  <div v-if="part < 2">
    <p class="flex justify-between text-base font-bold"><span>{{ tickets[part]!.station }}</span><span>KOT {{ tickets[part]!.no }}</span></p>
    <p>Table 7 · Captain C1</p>
    <p class="my-2 border-t border-dashed border-neutral-500" />
    <p v-for="l in tickets[part]!.lines" :key="l" class="text-base font-bold">{{ l }}</p>
    <p class="mt-3 border-2 border-black py-0.5 text-center text-base font-bold">JAIN</p>
  </div>
  <div v-else-if="part === 2">
    <p class="text-center text-base font-bold">DEMO CAFÉ</p>
    <p class="text-center">TAX INVOICE · SBR2627-000142</p>
    <p class="my-2 border-t border-dashed border-neutral-500" />
    <p v-for="l in bill.lines" :key="l.id" class="flex justify-between"><span>{{ l.qty }} {{ l.name }}</span><span>{{ formatMoney(l.grossPaise) }}</span></p>
    <p class="my-2 border-t border-dashed border-neutral-500" />
    <p class="flex justify-between"><span>CGST 2.5%</span><span>{{ formatMoney(bill.cgstPaise) }}</span></p>
    <p class="flex justify-between"><span>SGST 2.5%</span><span>{{ formatMoney(bill.sgstPaise) }}</span></p>
    <p class="mt-1 flex justify-between border-t border-neutral-900 pt-1 text-lg font-bold"><span>TOTAL</span><span>{{ formatMoney(bill.totalPaise) }}</span></p>
  </div>
  <div v-else class="text-center">
    <svg :viewBox="`0 0 ${N} ${N}`" class="mx-auto w-32" shape-rendering="crispEdges" role="img" aria-label="Sample UPI code">
      <g v-for="[x, y] in [[0, 0], [N - 7, 0], [0, N - 7]]" :key="`${x}-${y}`" :transform="`translate(${x} ${y})`"><path d="M0 0h7v7H0zM1 1v5h5V1z" fill-rule="evenodd" /><path d="M2 2h3v3H2z" /></g>
      <rect v-for="c in cells" :key="`${c.x}.${c.y}`" :x="c.x" :y="c.y" width="1" height="1" />
    </svg>
    <p class="mt-2 font-bold">Pay {{ formatMoney(bill.totalPaise) }} by UPI</p>
    <p>Thank you, visit again</p>
  </div>
</template>
