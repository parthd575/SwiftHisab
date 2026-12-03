<script setup lang="ts">
import { computed, ref } from 'vue';
import { useIsMutating } from '@tanstack/vue-query';
import { Cloud, CloudOff, RefreshCw, TriangleAlert } from 'lucide-vue-next';
import Chip from '../shared/ui/Chip.vue';
import SyncSheet from '../shared/offline/SyncSheet.vue';
import { net } from '../shared/offline/state.ts';
import { failedCount, pendingCount } from '../shared/offline/outbox.ts';
import { t } from '../shared/i18n/index.ts';

const saving = useIsMutating();
const open = ref(false);
const view = computed(() => {
  if (failedCount.value) return { tone: 'danger' as const, icon: TriangleAlert, text: t('off.attention', { n: failedCount.value }) };
  if (!net.online) return { tone: 'danger' as const, icon: CloudOff, text: pendingCount.value ? t('off.offlineN', { n: pendingCount.value }) : t('off.offline') };
  if (net.syncing) return { tone: 'info' as const, icon: RefreshCw, text: t('off.syncing') };
  if (pendingCount.value) return { tone: 'accent' as const, icon: RefreshCw, text: t('off.pending', { n: pendingCount.value }) };
  if (saving.value) return { tone: 'info' as const, icon: RefreshCw, text: 'Saving…' };
  return { tone: 'ok' as const, icon: Cloud, text: 'Synced' };
});
</script>

<template>
  <button type="button" class="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full" :aria-label="view.text" @click="open = true"><Chip :tone="view.tone" :icon="view.icon"><span :class="view.tone === 'ok' && 'max-sm:sr-only'">{{ view.text }}</span></Chip></button>
  <SyncSheet :open="open" @close="open = false" />
</template>
