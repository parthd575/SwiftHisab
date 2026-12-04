<script setup lang="ts">
/** The paper in the slot is fed out again whenever `job` changes. */
defineProps<{ job?: string | number }>();
</script>

<template>
  <div>
    <div class="printer-out">
      <div :key="job" class="feeding"><div class="slip roll roll-top px-4 pb-6"><slot /></div></div>
    </div>
    <div class="printer-body" aria-hidden="true"><span class="printer-led" /><span class="printer-key" /></div>
  </div>
</template>
