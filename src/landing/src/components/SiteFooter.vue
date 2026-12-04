<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { ArrowUp } from 'lucide-vue-next';
import { appUrl } from '../config.ts';
import { useReduced } from '../lib/motion.ts';

const year = new Date().getFullYear();
const links = [['#counter', 'Try it'], ['#order', 'One order'], ['#trades', 'Businesses'], ['#guard', 'Leakage Guard'], ['#gst', 'GST bills'], ['#faq', 'Questions'], [appUrl, 'Sign in'], ['#demo', 'Book a demo']] as const;

/* The name is cut into slices that sit closer toward the base, like a shutter almost down.
   Each cut is [where, how thick] in percent of the line, placed clear of every letter edge in Anek Latin.
   The box ends at the baseline, 84% of the way down the line. */
const cuts = [[26, 1.5], [40.4, 1.3], [53.4, 1.1], [64, 0.9], [72.6, 0.7], [79.4, 0.5]] as const;
const slices = [-12, 18, -24, 14, -18, 10, -7].map((from, i) => {
  const top = i ? cuts[i - 1]![0] + cuts[i - 1]![1] : 0, bottom = cuts[i]?.[0] ?? 100;
  return { clip: `inset(${top}% -20% ${100 - bottom}% -20%)`, from: `${from}%`, mid: (top + Math.min(bottom, 84)) / 168 };
});

/* Swiping across the name drags the slices under the pointer; they spring back on their own. */
const reduced = useReduced();
const name = ref<HTMLElement | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
const pull = (at: number, dx: number) => [...name.value!.children].forEach((el, i) => {
  const near = Math.max(0, 1 - Math.abs(slices[i]!.mid - at) / 0.3);
  (el as HTMLElement).style.translate = `${dx * near}px 0`;
});
function swipe(e: PointerEvent) {
  if (reduced.value || e.pointerType === 'touch') return;
  const box = name.value!.getBoundingClientRect();
  pull((e.clientY - box.top) / box.height, Math.max(-110, Math.min(110, e.movementX * 5)));
  clearTimeout(timer);
  timer = setTimeout(() => name.value && pull(0, 0), 90);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <footer class="night on-dark text-on-pine">
    <div class="wide grid gap-12 pb-10 pt-16 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:pb-12 lg:pt-20">
      <div>
        <p lang="hi-Latn" class="font-display text-[clamp(3.25rem,7.2vw,8rem)] font-semibold leading-[.88] tracking-[-.05em]">Hisab<br />barabar.</p>
        <p class="mt-6 text-lg text-on-pine-2">The day’s accounts, settled.</p>
      </div>
      <nav aria-label="Footer" class="grid grid-cols-2 gap-x-8">
        <a v-for="[href, label] in links" :key="label" :href="href" class="foot-link">{{ label }}</a>
      </nav>
    </div>
    <div class="wide flex items-center justify-between gap-6 text-sm text-on-pine-2">
      <p>© {{ year }} SwiftHisab. Software, not tax or legal advice.</p>
      <a href="#main" class="to-top" aria-label="Back to top"><ArrowUp :size="22" aria-hidden="true" /></a>
    </div>
    <div class="name-track" aria-hidden="true" @pointermove="swipe">
      <div ref="name" class="name"><p v-for="(s, i) in slices" :key="i" :style="{ clipPath: s.clip, '--from': s.from }">Swift<span>Hisab</span></p></div>
    </div>
  </footer>
</template>
