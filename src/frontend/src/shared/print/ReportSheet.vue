<script setup lang="ts">
import type { PrintableReport } from './state.ts';

/** A report on paper: black on white, the header row repeats on every page, rows never split across pages. */
defineProps<{ report: PrintableReport }>();
</script>

<template>
  <section class="report-sheet">
    <header>
      <h1>{{ report.title }}</h1>
      <p>{{ report.outlet }} · {{ report.period }}</p>
    </header>
    <table>
      <thead><tr><th v-for="(c, i) in report.columns" :key="i" :class="{ r: c.right }">{{ c.label }}</th></tr></thead>
      <tbody><tr v-for="(row, n) in report.rows" :key="n"><td v-for="(v, i) in row" :key="i" :class="{ r: report.columns[i]!.right }">{{ v }}</td></tr></tbody>
      <tfoot v-if="report.totals"><tr><td v-for="(v, i) in report.totals" :key="i" :class="{ r: report.columns[i]!.right }">{{ v }}</td></tr></tfoot>
    </table>
    <footer>{{ report.generated }}</footer>
  </section>
</template>

<style scoped>
.report-sheet { color: #000; background: #fff; font: 11px/1.35 system-ui, sans-serif; }
h1 { font-size: 18px; margin: 0; }
header p { margin: 2px 0 10px; color: #444; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 4px 6px; border-bottom: 1px solid #bbb; text-align: left; }
th { font-weight: 700; border-bottom: 2px solid #000; background: #f2f2f2; }
.r { text-align: right; font-variant-numeric: tabular-nums; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
tfoot td { font-weight: 700; border-top: 2px solid #000; border-bottom: none; }
footer { margin-top: 10px; color: #666; font-size: 9px; }
</style>
