<script setup lang="ts">
import { computed, ref } from 'vue';
import { Download } from 'lucide-vue-next';

const reports = {
  Restaurant: ['Item and category sales', 'Table performance', 'Kitchen speed by station', 'Voided items'],
  Kirana: ['Item-wise profit', 'Reorder list with last price', 'Slow-moving stock', 'Customer dues'],
  Garage: ['Labour vs parts margin', 'Parts used', 'Job turnaround', 'Vehicles due for service'],
};
type Kind = keyof typeof reports;
const kind = ref<Kind>('Restaurant');
const csv = computed(() => 'data:text/csv;charset=utf-8,' + encodeURIComponent('GST rate,Taxable value,CGST,SGST\n5%,52400.00,1310.00,1310.00\n18%,8200.00,738.00,738.00\n'));
</script>

<template>
  <h3>Reports your accountant will take</h3>
  <p class="mt-2 text-ink-2">Date ranges, totals, CSV and A4 printing, with a GSTR-1 export.</p>
  <div class="seg mt-5 self-start" role="group" aria-label="Business type for reports">
    <button v-for="k in (Object.keys(reports) as Kind[])" :key="k" type="button" class="press !px-3" :aria-pressed="kind === k" @click="kind = k"><span v-if="kind === k" class="seg-pill" /><span class="seg-label">{{ k }}</span></button>
  </div>
  <ul class="mt-4 flex-1" aria-live="polite"><li v-for="r in reports[kind]" :key="r" class="border-b border-line py-2.5 font-semibold">{{ r }}</li></ul>
  <a :href="csv" download="swifthisab-sample-gst.csv" class="btn btn-ink mt-5 self-start"><Download :size="17" aria-hidden="true" />Download a sample CSV</a>
</template>
