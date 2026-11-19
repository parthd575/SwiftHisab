<script setup lang="ts">
import { computed } from 'vue';
import qrcode from 'qrcode-generator';

/** Rendered locally as SVG: no network, works offline, scales crisply on any screen. */
const props = defineProps<{ value: string; label: string }>();
const svg = computed(() => { const q = qrcode(0, 'M'); q.addData(props.value); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); });
</script>

<template><div class="mx-auto aspect-square w-full max-w-64 rounded-card bg-white p-2 [&_svg]:size-full" role="img" :aria-label="label" v-html="svg" /></template>
