<script setup lang="ts">
import TileSales from './TileSales.vue';
import TileTicket from './TileTicket.vue';
import TileSearch from './TileSearch.vue';
import TileScan from './TileScan.vue';
import TileRoles from './TileRoles.vue';
import TileReports from './TileReports.vue';
const tile = 'flex min-w-0 flex-col rounded-2xl p-6 sm:p-8';
</script>

<template>
  <section id="more" class="section border-t border-line" aria-labelledby="more-title">
    <div class="wrap">
      <h2 id="more-title" class="max-w-3xl">The rest of the day, handled in the same place</h2>
      <p class="lede mt-5">Each panel below works. The figures in them are sample data.</p>
      <div class="mt-12 grid gap-4 md:grid-cols-6">
        <article :class="[tile, 'border border-line bg-white md:col-span-6 lg:col-span-4']"><TileSales /></article>
        <article :class="[tile, 'bg-pink md:col-span-3 lg:col-span-2 lg:row-span-2']"><TileTicket /></article>
        <article :class="[tile, 'on-dark bg-carbon text-on-carbon md:col-span-3 lg:col-span-2']"><TileSearch /></article>
        <article :class="[tile, 'bg-yellow md:col-span-3 lg:col-span-2']"><TileScan /></article>
        <article :class="[tile, 'bg-mint md:col-span-3 lg:col-span-3']"><TileRoles /></article>
        <article :class="[tile, 'border border-line bg-white md:col-span-6 lg:col-span-3']"><TileReports /></article>
      </div>
    </div>
  </section>
</template>
