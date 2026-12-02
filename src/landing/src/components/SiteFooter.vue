<script setup lang="ts">
import Logo from './Logo.vue';
import { appUrl } from '../config.ts';
const year = new Date().getFullYear();
</script>

<template>
  <footer class="on-dark border-t border-carbon-line bg-carbon pb-10 pt-12 text-on-carbon">
    <div class="wrap">
      <div class="flex flex-col justify-between gap-8 sm:flex-row">
        <div><Logo /><p class="mt-3 max-w-xs text-on-carbon-2">Point of sale for cafés, restaurants, kirana stores and garages in India.</p></div>
        <nav aria-label="Footer" class="flex flex-wrap items-start gap-x-8">
          <a href="#trades" class="link inline-flex min-h-11 items-center">Businesses</a>
          <a href="#guard" class="link inline-flex min-h-11 items-center">Leakage Guard</a>
          <a href="#faq" class="link inline-flex min-h-11 items-center">Questions</a>
          <a :href="appUrl" class="link inline-flex min-h-11 items-center">Sign in</a>
          <a href="#demo" class="link inline-flex min-h-11 items-center">Book a demo</a>
        </nav>
      </div>
      <p class="mt-10 text-sm text-on-carbon-2">© {{ year }} SwiftHisab. Software, not tax or legal advice.</p>
    </div>
  </footer>
</template>
