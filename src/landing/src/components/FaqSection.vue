<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
const faqs = [
  ['What hardware do I need?', 'A phone, tablet or computer with a modern browser. Bills and kitchen tickets print through the device’s print dialog, on 58 mm or 80 mm thermal printers it already knows.'],
  ['Does it work without internet?', 'Not for orders and billing yet: those need a connection. The app installs on the device and keeps the menu saved, and an offline queue is planned.'],
  ['Does it handle GST?', 'It calculates CGST and SGST, numbers invoices without gaps for each financial year, supports the composition scheme and tax-inclusive prices, corrects bills with credit notes and exports GSTR-1. Confirm your own scheme and rates with your accountant.'],
  ['Which languages does it speak?', 'English, Gujarati and Hindi, with rupees in Indian digit grouping. The Gujarati and Hindi wording is still due a review by native speakers.'],
  ['Can it send bills on WhatsApp or take Zomato and Swiggy orders?', 'Not yet. Both are planned. Today you can record those channels on an order, show a UPI QR and print the bill.'],
  ['Can staff delete a bill?', 'No. Bills are corrected with a linked credit note, which needs a manager’s PIN and is written to the audit log.'],
];
</script>

<template>
  <section id="faq" class="section" aria-labelledby="faq-title">
    <div class="wrap grid gap-10 lg:grid-cols-[.8fr_1.2fr]">
      <div><h2 id="faq-title">Straight answers, including the “not yet”s</h2></div>
      <div class="border-t border-ink">
        <details v-for="[q, a] in faqs" :key="q" class="faq group border-b border-line" name="faq">
          <summary class="flex min-h-[4.5rem] list-none items-center justify-between gap-4 py-4 font-display text-xl font-semibold [&::-webkit-details-marker]:hidden">{{ q }}<Plus :size="20" class="shrink-0 transition-transform duration-200 ease-out-strong group-open:rotate-45" aria-hidden="true" /></summary>
          <p class="max-w-2xl pb-5 text-ink-2">{{ a }}</p>
        </details>
      </div>
    </div>
  </section>
</template>
