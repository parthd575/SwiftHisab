<script setup lang="ts">
import LiveCounter from './LiveCounter.vue';
</script>

<template>
  <section id="counter" class="section" aria-labelledby="counter-title">
    <div class="wrap">
      <div class="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <h2 id="counter-title">Make a bill <em class="!inline">right here</em></h2>
        <p class="lede">Tap dishes, send them to the kitchen and take a UPI payment. It plays by itself until you touch it.</p>
      </div>
      <div class="mt-10"><LiveCounter /></div>
    </div>
  </section>
</template>
