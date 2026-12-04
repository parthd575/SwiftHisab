<script setup lang="ts">
import { mergeSettings } from '@pos/shared';
import Receipt from './Receipt.vue';
import KotSlip from './KotSlip.vue';
import ReportSheet from './ReportSheet.vue';
import { printState } from './state.ts';
import { useOutletRecord } from '../lib/settings.ts';

/** Invisible on screen; on paper it is the only thing that prints. Copies are separate slips with page breaks so one dialog prints them all. */
const { outlet } = useOutletRecord();
const cfg = () => (printState.job && 'print' in printState.job && printState.job.print) || mergeSettings(outlet.value?.settings).print;
</script>

<template>
  <div class="print-root" aria-hidden="true">
    <template v-if="printState.job?.kind === 'bill'">
      <Receipt v-for="n in cfg().copies" :key="n" :invoice="printState.job.invoice" :outlet="printState.job.outlet" :print="cfg()" :table-name="printState.job.tableName" :copy="printState.job.copy" :watermark="printState.job.watermark" />
    </template>
    <ReportSheet v-else-if="printState.job?.kind === 'report'" :report="printState.job.report" />
    <template v-else-if="printState.job?.kind === 'kot'">
      <KotSlip v-for="k in printState.job.kots" :key="k.id" :kot="k" :table-name="printState.job.tableName" :print="cfg()" />
    </template>
  </div>
</template>
