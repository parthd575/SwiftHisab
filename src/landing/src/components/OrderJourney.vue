<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import JourneyArt from './JourneyArt.vue';
import JourneyPaper from './JourneyPaper.vue';

const steps = [
  { title: 'The captain takes the order', body: 'On a phone, at the table. One tap marks it as a Jain table.', tone: 'tone-apricot', paper: [] },
  { title: 'Each station gets its own ticket', body: 'Tandoor and drinks print separately, with the Jain note boxed.', tone: 'tone-butter', paper: [0, 1] },
  { title: 'GST lands on the bill', body: 'CGST and SGST on every line, and an invoice number with no gaps.', tone: 'tone-mint', paper: [2] },
  { title: 'The customer pays by UPI', body: 'The code prints on the bill. Cash, card and split payments work too.', tone: 'tone-butter', paper: [3] },
  { title: 'The owner sees the sale', body: 'From home, next to every void and discount of the day.', tone: 'tone-apricot', paper: [] },
];
// How much of the roll is out after each step, counted in slips.
const printed = [1, 2, 3, 4, 4];
const MOVE = 1, REST = 0.4;

const track = ref<HTMLElement | null>(null);
const roll = ref<HTMLElement | null>(null);
const active = ref(0);
let cleanup: (() => void) | undefined;
let jump: ((i: number) => void) | undefined;

onMounted(() => {
  // GSAP is fetched only when the section is getting close. The sticky layout is plain CSS, so nothing on the page shifts when it arrives.
  const near = new IntersectionObserver(async ([e]) => {
    if (!e!.isIntersecting) return;
    near.disconnect();
    const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
    if (!track.value) return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px) and (min-height: 660px) and (prefers-reduced-motion: no-preference)', () => {
      const el = roll.value!;
      const slips = [...el.querySelectorAll<HTMLElement>('[data-slip]')];
      const hidden = (n: number) => el.offsetHeight - (slips[n - 1]!.offsetTop + slips[n - 1]!.offsetHeight); // what is still inside the printer
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: track.value, start: 'top 55%', end: 'bottom bottom', scrub: 0.5, invalidateOnRefresh: true,
          onUpdate: (self) => (active.value = Math.min(steps.length - 1, Math.floor(self.progress * steps.length))),
        },
      });
      tl.fromTo(el, { y: () => el.offsetHeight }, { y: () => hidden(printed[0]!), duration: MOVE }).to({}, { duration: REST });
      for (const n of printed.slice(1, 4)) tl.to(el, { y: () => hidden(n), duration: MOVE }).to({}, { duration: REST });
      tl.to(el, { y: -64, rotation: -2, duration: MOVE, ease: 'power2.out' }).to({}, { duration: REST }); // torn off and handed over
      const st = tl.scrollTrigger!;
      jump = (i) => scrollTo({ top: st.start + ((i + 0.82) / steps.length) * (st.end - st.start), behavior: 'smooth' });
      return () => { jump = undefined; };
    });
    cleanup = () => mm.revert();
  }, { rootMargin: '900px 0px' });
  near.observe(track.value!);
  cleanup = () => near.disconnect();
});
onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <section id="order" aria-labelledby="order-title" class="bg-white">
    <div ref="track" class="max-scene:section scene:h-[480vh]">
      <div class="scene:sticky scene:top-0 scene:flex scene:h-screen scene:items-center scene:pb-6 scene:pt-24">
        <div class="wrap scene:grid scene:h-full scene:max-h-[50rem] scene:grid-cols-[minmax(0,.8fr)_minmax(0,1.6fr)] scene:items-center scene:gap-12">
          <div>
            <h2 id="order-title" class="scene:!text-5xl">Table 7, from <em>order to owner</em></h2>
            <!-- With room to scroll: a list that follows the paper. -->
            <ol class="mt-8 hidden scene:block">
              <li v-for="(s, i) in steps" :key="s.title">
                <button type="button" class="flex w-full gap-4 py-2 text-left" :aria-current="active === i ? 'step' : undefined" @click="jump?.(i)">
                  <span class="mt-[.3rem] h-5 w-1.5 shrink-0 rounded-full transition-colors duration-300" :class="active >= i ? 'bg-gold' : 'bg-line'" aria-hidden="true" />
                  <span>
                    <span class="block font-display text-[1.3125rem] font-semibold leading-tight tracking-tight transition-colors duration-200" :class="active === i ? 'text-ink' : 'text-ink-2'">{{ s.title }}</span>
                    <span class="grid transition-[grid-template-rows,opacity] duration-300 ease-out-strong" :class="active === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"><span class="overflow-hidden text-ink-2"><span class="block pt-1.5">{{ s.body }}</span></span></span>
                  </span>
                </button>
              </li>
            </ol>
          </div>

          <div class="relative hidden h-full overflow-hidden rounded-[32px] scene:block" aria-hidden="true">
            <div v-for="(s, i) in steps" :key="s.title" class="absolute inset-0 transition-opacity duration-500" :class="[s.tone, active === i ? 'opacity-100' : 'opacity-0']" />
            <div class="absolute bottom-10 left-[6%] top-0 flex w-[min(21rem,42%)] flex-col">
              <div class="printer-out paper-fade flex-1"><div ref="roll" class="slip roll torn roll-long absolute inset-x-[7%] bottom-0 translate-y-full px-5 pt-5">
                <div v-for="n in 4" :key="n" data-slip class="pb-6" :class="n === 2 || n === 3 ? 'cut pt-6' : n === 4 ? 'pb-8' : ''"><JourneyPaper :part="n - 1" /></div>
              </div></div>
              <div class="printer-body shrink-0"><span class="printer-led" /><span class="printer-key" /></div>
            </div>
            <div class="absolute inset-y-0 right-[5%] w-[44%]">
              <div v-for="(s, i) in steps" :key="s.title" class="absolute inset-0 grid place-items-center transition-[opacity,transform,visibility] duration-500 ease-out-strong" :class="active === i ? 'visible opacity-100' : ['invisible opacity-0', i < active ? '-translate-y-10 scale-[.97]' : 'translate-y-12 scale-[.97]']"><JourneyArt :step="i" /></div>
            </div>
          </div>

          <!-- Phones, short windows and reduced motion: the same five steps as plain reading. -->
          <ol class="mt-10 grid gap-10 md:grid-cols-2 scene:hidden">
            <li v-for="(s, i) in steps" :key="s.title" :class="i === 4 ? 'md:col-span-2' : ''">
              <h3>{{ s.title }}</h3><p class="mt-2 text-ink-2">{{ s.body }}</p>
              <div class="mt-5 grid min-h-72 place-items-center gap-4 rounded-3xl p-5 sm:p-8" :class="s.tone">
                <div v-for="n in s.paper" :key="n" class="slip torn w-full max-w-[18rem] px-5 pt-5 shadow-float"><JourneyPaper :part="n" /></div>
                <JourneyArt v-if="!s.paper.length" :step="i" />
              </div>
            </li>
          </ol>
        </div>
      </div>
    </div>
  </section>
</template>
