<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Menu, X } from 'lucide-vue-next';
import { AnimatePresence, m } from 'motion-v';
import Logo from './Logo.vue';
import { appUrl } from '../config.ts';
import { easeOut } from '../lib/motion.ts';

const links = [['#counter', 'Try it'], ['#order', 'One order'], ['#trades', 'Businesses'], ['#guard', 'Leakage Guard'], ['#gst', 'GST bills'], ['#faq', 'Questions']] as const;
const open = ref(false);
const solid = ref(false);
const dark = ref(false); // a dark section is under the bar
const toggle = ref<HTMLButtonElement | null>(null);
const onScroll = () => {
  solid.value = scrollY > 24;
  dark.value = [...document.querySelectorAll('.counter-top, section.on-dark, footer.on-dark')].some((el) => { const r = el.getBoundingClientRect(); return r.top < 42 && r.bottom > 42; });
};
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && open.value) { open.value = false; toggle.value?.focus(); } };
onMounted(() => { onScroll(); addEventListener('scroll', onScroll, { passive: true }); addEventListener('keydown', onKey); });
onBeforeUnmount(() => { removeEventListener('scroll', onScroll); removeEventListener('keydown', onKey); });
</script>

<template>
  <header class="fixed inset-x-0 top-3 z-40">
    <div class="nav-bar wrap rounded-[20px] pl-4 pr-2" :class="{ solid: solid || open, smoked: dark, open, 'on-dark': dark }">
      <div class="flex h-[3.75rem] items-center justify-between gap-4">
        <a href="#main" class="inline-flex min-h-11 items-center" aria-label="SwiftHisab, back to top"><Logo /></a>
        <nav aria-label="Page" class="hidden text-[.9375rem] font-medium xl:flex">
          <a v-for="[href, label] in links" :key="href" :href="href" class="press inline-flex min-h-11 items-center rounded-xl px-3.5 hover:bg-current/8">{{ label }}</a>
        </nav>
        <div class="flex items-center gap-2">
          <a :href="appUrl" class="press hidden min-h-11 items-center rounded-xl px-3.5 text-[.9375rem] font-medium hover:bg-current/8 sm:inline-flex">Sign in</a>
          <a href="#demo" class="btn !min-h-11 !px-4 text-[.9375rem] max-[359px]:!hidden" :class="dark ? 'btn-gold' : 'btn-leaf'">Book a demo</a>
          <button ref="toggle" type="button" class="press grid size-11 place-items-center rounded-[14px] bg-current/8 xl:hidden" :aria-expanded="open" aria-controls="menu" :aria-label="open ? 'Close menu' : 'Open menu'" @click="open = !open">
            <component :is="open ? X : Menu" :size="20" aria-hidden="true" />
          </button>
        </div>
      </div>
      <AnimatePresence>
        <m.nav v-if="open" id="menu" key="menu" aria-label="Menu" class="xl:hidden"
          :initial="{ opacity: 0, y: -8 }" :animate="{ opacity: 1, y: 0 }" :exit="{ opacity: 0, y: -8, transition: { duration: 0.12 } }" :transition="{ duration: 0.2, ease: easeOut }">
          <ul class="border-t border-current/15 py-2">
            <li v-for="[href, label] in links" :key="href"><a :href="href" class="flex min-h-12 items-center text-lg font-medium" @click="open = false">{{ label }}</a></li>
            <li><a :href="appUrl" class="flex min-h-12 items-center text-lg font-medium">Sign in</a></li>
          </ul>
        </m.nav>
      </AnimatePresence>
    </div>
  </header>
</template>
