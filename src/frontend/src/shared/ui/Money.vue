<script setup lang="ts">
import { formatMoney } from '@pos/shared';

defineProps<{ paise: number }>();
</script>

<template><span class="num">{{ formatMoney(paise) }}</span></template>
