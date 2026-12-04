<script setup lang="ts">
import TileSales from './TileSales.vue';
import TileTicket from './TileTicket.vue';
import TileSearch from './TileSearch.vue';
import TileScan from './TileScan.vue';
import TileRoles from './TileRoles.vue';
import TileReports from './TileReports.vue';
const tile = 'flex min-w-0 flex-col rounded-[28px] p-6 sm:p-8';
</script>

<template>
  <section id="more" class="section" aria-labelledby="more-title">
    <div class="wrap">
      <h2 id="more-title" class="max-w-3xl">Reports, staff and search, <em>ready to try</em></h2>
      <p class="lede mt-5">Every panel below works. The figures are sample data.</p>
      <div class="mt-12 grid gap-4 md:grid-cols-6">
        <article :class="[tile, 'bg-white shadow-soft md:col-span-6 lg:col-span-4']"><TileSales /></article>
        <article :class="[tile, 'tone-apricot md:col-span-3 lg:col-span-2 lg:row-span-2']"><TileTicket /></article>
        <article :class="[tile, 'on-dark ledger overflow-hidden text-on-pine md:col-span-3 lg:col-span-2']"><TileSearch /></article>
        <article :class="[tile, 'tone-butter md:col-span-3 lg:col-span-2']"><TileScan /></article>
        <article :class="[tile, 'tone-mint md:col-span-3 lg:col-span-3']"><TileRoles /></article>
        <article :class="[tile, 'on-dark ledger overflow-hidden text-on-pine !pb-0 md:col-span-6 lg:col-span-3']"><TileReports /></article>
      </div>
    </div>
  </section>
</template>
