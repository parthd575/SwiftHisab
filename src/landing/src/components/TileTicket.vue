<script setup lang="ts">
import { ref } from 'vue';
import { AnimatePresence, m } from 'motion-v';
import { easeOut } from '../lib/motion.ts';

const langs = [
  { id: 'en', name: 'English', title: 'KITCHEN · T4', items: ['2 × Paneer Tikka', '1 × Dal Khichdi', '3 × Butter Naan'], diet: 'JAIN · NO ONION, NO GARLIC', bar: 'DRINKS · T4', drinks: ['2 × Masala Chaas', '1 × Cold Coffee'] },
  { id: 'gu', name: 'ગુજરાતી', title: 'રસોડું · T4', items: ['2 × પનીર ટિક્કા', '1 × દાળ ખીચડી', '3 × બટર નાન'], diet: 'જૈન · કાંદા-લસણ વગર', bar: 'પીણાં · T4', drinks: ['2 × મસાલા છાશ', '1 × કોલ્ડ કોફી'] },
  { id: 'hi', name: 'हिन्दी', title: 'रसोई · T4', items: ['2 × पनीर टिक्का', '1 × दाल खिचड़ी', '3 × बटर नान'], diet: 'जैन · बिना प्याज़-लहसुन', bar: 'पेय · T4', drinks: ['2 × मसाला छाछ', '1 × कोल्ड कॉफ़ी'] },
];
const pick = ref(1);
</script>

<template>
  <h3>Tickets the whole kitchen can read</h3>
  <p class="mt-2">The app runs in English, Gujarati and Hindi, and dietary requests are boxed.</p>
  <div class="seg mt-5 self-start !bg-white/60" role="group" aria-label="Ticket language">
    <button v-for="(l, i) in langs" :key="l.id" type="button" class="press" :lang="l.id" :aria-pressed="pick === i" @click="pick = i"><span v-if="pick === i" class="seg-pill" /><span class="seg-label">{{ l.name }}</span></button>
  </div>
  <div class="mt-6 flex flex-1 flex-col items-center justify-center gap-5">
    <div class="slip torn w-full max-w-[17rem] rotate-1 p-5 !text-[.9375rem] shadow-[0_24px_40px_-24px_rgb(90_20_40/.5)]">
      <AnimatePresence mode="wait" :initial="false">
        <m.div :key="pick" :lang="langs[pick]!.id" :initial="{ opacity: 0, filter: 'blur(4px)' }" :animate="{ opacity: 1, filter: 'blur(0px)' }" :exit="{ opacity: 0, filter: 'blur(4px)' }" :transition="{ duration: 0.16, ease: easeOut }">
          <p class="font-bold">{{ langs[pick]!.title }}</p>
          <p class="my-2 border-t border-dashed border-neutral-500" />
          <p v-for="it in langs[pick]!.items" :key="it" class="py-0.5 font-bold">{{ it }}</p>
          <p class="mt-3 border-2 border-black p-1.5 text-center font-bold">{{ langs[pick]!.diet }}</p>
        </m.div>
      </AnimatePresence>
    </div>
    <div class="slip torn hidden w-full max-w-[15.5rem] -rotate-2 p-5 !text-[.9375rem] shadow-[0_24px_40px_-24px_rgb(90_20_40/.5)] lg:block" :lang="langs[pick]!.id">
      <p class="font-bold">{{ langs[pick]!.bar }}</p>
      <p class="my-2 border-t border-dashed border-neutral-500" />
      <p v-for="it in langs[pick]!.drinks" :key="it" class="py-0.5 font-bold">{{ it }}</p>
    </div>
  </div>
</template>
