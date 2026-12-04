<script setup lang="ts">
import { computed, ref } from 'vue';
import { AnimatePresence, LayoutGroup, m } from 'motion-v';
import { Plus } from 'lucide-vue-next';
import { easeOut, tabKey } from '../lib/motion.ts';

// The short answer comes first and is never softened: what is not built yet says so.
const faqs = [
  { q: 'Does it handle GST?', word: 'Yes', tone: 'tone-mint', a: 'CGST and SGST, invoice numbers without gaps, the composition scheme, tax-inclusive prices, credit notes and a GSTR-1 export. Confirm your own scheme and rates with your accountant.' },
  { q: 'Can staff delete a bill?', word: 'No', tone: 'tone-apricot', a: 'Bills are corrected with a linked credit note. That needs a manager’s PIN and is written to the audit log.' },
  { q: 'Does it work without internet?', word: 'Not yet', tone: 'tone-butter', a: 'Orders and billing need a connection today. The app installs on the device and keeps the menu saved, and an offline queue is planned.' },
  { q: 'What hardware do I need?', word: 'A browser', tone: 'tone-mint', a: 'Any recent phone, tablet or computer. Bills and kitchen tickets print through the device’s print dialog, on 58 mm or 80 mm thermal printers it already knows.' },
  { q: 'Which languages does it speak?', word: 'Three', tone: 'tone-apricot', a: 'English, Gujarati and Hindi, with rupees in Indian digit grouping. The Gujarati and Hindi wording is still due a review by native speakers.' },
  { q: 'WhatsApp bills, Zomato and Swiggy?', word: 'Not yet', tone: 'tone-butter', a: 'Both are planned. Today you can record those channels on an order, show a UPI code and print the bill.' },
];
const active = ref(0);
const faq = computed(() => faqs[active.value]!);
</script>

<template>
  <section id="faq" class="section" aria-labelledby="faq-title">
    <div class="wrap">
      <h2 id="faq-title">Questions owners ask, <em>answered in a word</em></h2>

      <div class="mt-12 hidden grid-cols-[1fr_1.15fr] gap-10 lg:grid">
        <LayoutGroup id="faq">
          <div class="grid content-between" role="tablist" aria-label="Questions" aria-orientation="vertical">
            <button v-for="(f, i) in faqs" :id="`q-${i}`" :key="f.q" type="button" role="tab" class="relative flex min-h-[4.75rem] items-center rounded-[22px] px-6 text-left font-display text-2xl font-semibold tracking-tight transition-colors duration-200" :class="active === i ? 'text-ink' : 'text-ink-2 hover:text-ink'"
              :aria-selected="active === i" aria-controls="faq-answer" :tabindex="active === i ? 0 : -1" @click="active = i" @keydown="active = tabKey($event, i, faqs.length, true) ?? active">
              <m.span v-if="active === i" layout-id="faq-pill" class="absolute inset-0 rounded-[22px] bg-white shadow-soft" :transition="{ type: 'spring', duration: 0.45, bounce: 0.12 }" />
              <span class="relative">{{ f.q }}</span>
            </button>
          </div>
        </LayoutGroup>
        <div id="faq-answer" role="tabpanel" :aria-labelledby="`q-${active}`" class="relative min-h-[31rem] overflow-hidden rounded-[32px]">
          <div v-for="(f, i) in faqs" :key="f.q" class="absolute inset-0 transition-opacity duration-300" :class="[f.tone, active === i ? 'opacity-100' : 'opacity-0']" aria-hidden="true" />
          <AnimatePresence mode="wait" :initial="false">
            <m.div :key="active" class="relative flex h-full flex-col justify-between p-11" :initial="{ opacity: 0 }" :animate="{ opacity: 1 }" :exit="{ opacity: 0, transition: { duration: 0.1 } }" :transition="{ duration: 0.2 }">
              <p class="overflow-hidden pb-3 font-display text-[clamp(5rem,9vw,8.5rem)] font-bold leading-[.95] tracking-[-.055em]">
                <m.span class="block" :initial="{ y: '70%' }" :animate="{ y: 0 }" :transition="{ duration: 0.45, ease: easeOut }">{{ faq.word }}</m.span>
              </p>
              <p class="max-w-[34rem] text-xl leading-relaxed">{{ faq.a }}</p>
            </m.div>
          </AnimatePresence>
        </div>
      </div>

      <div class="mt-9 grid gap-3 lg:hidden">
        <details v-for="(f, i) in faqs" :key="f.q" class="group overflow-hidden rounded-[24px]" :class="f.tone" name="faq" :open="i === 0">
          <summary class="flex min-h-16 list-none items-center justify-between gap-4 px-5 py-4 font-display text-xl font-semibold leading-tight tracking-tight [&::-webkit-details-marker]:hidden">{{ f.q }}<Plus :size="20" class="shrink-0 transition-transform duration-200 ease-out-strong group-open:rotate-45" aria-hidden="true" /></summary>
          <div class="px-5 pb-6"><p class="font-display text-6xl font-bold tracking-[-.05em]">{{ f.word }}</p><p class="mt-3">{{ f.a }}</p></div>
        </details>
      </div>
    </div>
  </section>
</template>
