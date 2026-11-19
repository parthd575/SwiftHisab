<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { useIsMutating } from '@tanstack/vue-query';
import { Cloud, CloudOff, RefreshCw } from 'lucide-vue-next';
import Chip from '../shared/ui/Chip.vue';

const online = ref(navigator.onLine);
const set = () => (online.value = navigator.onLine);
addEventListener('online', set); addEventListener('offline', set);
onBeforeUnmount(() => { removeEventListener('online', set); removeEventListener('offline', set); });
const saving = useIsMutating();
</script>

<template>
  <Chip v-if="!online" tone="danger" :icon="CloudOff">Offline</Chip>
  <Chip v-else-if="saving" tone="info" :icon="RefreshCw">Saving…</Chip>
  <Chip v-else tone="ok" :icon="Cloud">Synced</Chip>
</template>
