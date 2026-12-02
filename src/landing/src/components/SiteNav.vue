<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Menu, X } from 'lucide-vue-next';
import { AnimatePresence, m } from 'motion-v';
import Logo from './Logo.vue';
import { appUrl } from '../config.ts';
import { easeOut } from '../lib/motion.ts';

const links = [['#trades', 'Businesses'], ['#order', 'How an order moves'], ['#guard', 'Leakage Guard'], ['#gst', 'GST bills'], ['#faq', 'Questions']] as const;
const open = ref(false);
const solid = ref(false);
const toggle = ref<HTMLButtonElement | null>(null);
const onScroll = () => (solid.value = scrollY > 8);
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && open.value) { open.value = false; toggle.value?.focus(); } };
onMounted(() => { onScroll(); addEventListener('scroll', onScroll, { passive: true }); addEventListener('keydown', onKey); });
onBeforeUnmount(() => { removeEventListener('scroll', onScroll); removeEventListener('keydown', onKey); });
</script>

<template>
  <header class="on-dark fixed inset-x-0 top-0 z-40 border-b text-on-carbon transition-colors duration-200"
    :class="solid || open ? 'border-carbon-line bg-carbon' : 'border-transparent'">
    <div class="wrap flex h-16 items-center justify-between gap-4">
      <a href="#main" class="inline-flex min-h-11 items-center" aria-label="SwiftHisab, back to top"><Logo /></a>
      <nav aria-label="Page" class="hidden gap-6 text-[.9375rem] text-on-carbon-2 xl:flex">
        <a v-for="[href, label] in links" :key="href" :href="href" class="link inline-flex min-h-11 items-center hover:text-on-carbon">{{ label }}</a>
      </nav>
      <div class="flex items-center gap-2">
        <a :href="appUrl" class="link hidden min-h-11 items-center px-2 text-[.9375rem] sm:inline-flex">Sign in</a>
        <a href="#demo" class="btn btn-pink !min-h-11 whitespace-nowrap !px-4 text-[.9375rem] max-[359px]:!hidden">Book a demo</a>
        <button ref="toggle" type="button" class="press grid size-11 place-items-center rounded-lg border border-carbon-line xl:hidden" :aria-expanded="open" aria-controls="menu" :aria-label="open ? 'Close menu' : 'Open menu'" @click="open = !open">
          <component :is="open ? X : Menu" :size="20" aria-hidden="true" />
        </button>
      </div>
    </div>
    <AnimatePresence>
      <m.nav v-if="open" id="menu" key="menu" aria-label="Menu" class="border-t border-carbon-line bg-carbon xl:hidden"
        :initial="{ opacity: 0, y: -8 }" :animate="{ opacity: 1, y: 0 }" :exit="{ opacity: 0, y: -8 }" :transition="{ duration: 0.2, ease: easeOut }">
        <ul class="wrap py-3">
          <li v-for="[href, label] in links" :key="href"><a :href="href" class="flex min-h-12 items-center text-lg" @click="open = false">{{ label }}</a></li>
          <li><a :href="appUrl" class="flex min-h-12 items-center text-lg">Sign in</a></li>
        </ul>
      </m.nav>
    </AnimatePresence>
  </header>
</template>
