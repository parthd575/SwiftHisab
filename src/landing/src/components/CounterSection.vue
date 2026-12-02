<script setup lang="ts">
import LiveCounter from './LiveCounter.vue';
</script>

<template>
  <section id="counter" class="section on-dark ledger text-on-carbon" aria-labelledby="counter-title">
    <div class="wrap">
      <h2 id="counter-title">Run the counter yourself</h2>
      <p class="lede mt-5">Tap dishes, send them to the kitchen and record a UPI payment. It plays by itself until you touch it, and the figures are sample data.</p>
      <div class="mt-9"><LiveCounter /></div>
    </div>
  </section>
</template>
