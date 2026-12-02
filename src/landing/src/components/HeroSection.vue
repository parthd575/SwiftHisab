<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next';
import AppScreens from './AppScreens.vue';
</script>

<template>
  <section class="ledger on-dark overflow-hidden pb-16 pt-24 text-on-carbon sm:pb-24 sm:pt-28" aria-labelledby="hero-title">
    <div class="wrap">
      <h1 id="hero-title" class="hero-title">
        <span class="hero-line">All-in-one POS for the café,</span>
        <span class="hero-line">the kirana and the garage.</span>
      </h1>
      <div class="hero-rise mt-6 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between" style="animation-delay: 220ms">
        <p class="lede">SwiftHisab takes the order, prints a GST bill and shows the owner every void and discount. It runs in the browser, on a phone, tablet or computer.</p>
        <div class="flex flex-col gap-3 sm:flex-row">
          <a href="#demo" class="btn btn-pink">Book a demo <ArrowRight :size="18" aria-hidden="true" /></a>
          <a href="#order" class="btn btn-line">Follow an order</a>
        </div>
      </div>
      <div class="hero-rise mt-9" style="animation-delay: 340ms"><AppScreens /></div>
    </div>
  </section>
</template>
