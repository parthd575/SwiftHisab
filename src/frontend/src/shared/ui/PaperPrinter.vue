<script setup lang="ts">
/** A slip of paper coming out of the bill printer. It is fed again whenever `job` changes. */
defineProps<{ job?: string | number; /** Plain text slip, shown but not read out. */ decorative?: boolean }>();
</script>

<template>
  <div :aria-hidden="decorative || undefined">
    <div class="printer-out"><div :key="job" class="feeding roll"><slot /></div></div>
    <div class="printer-body" aria-hidden="true"><span class="printer-led" /><span class="printer-key" /></div>
  </div>
</template>
