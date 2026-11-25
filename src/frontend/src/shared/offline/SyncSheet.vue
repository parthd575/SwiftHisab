<script setup lang="ts">
import { computed } from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import Sheet from '../ui/Sheet.vue';
import Btn from '../ui/Btn.vue';
import { outbox, remove, retry } from './outbox.ts';
import { net } from './state.ts';
import { probe, syncNow } from './sync.ts';
import { t } from '../i18n/index.ts';

/** The honest view of what is saved only on this device: nothing is hidden, nothing is dropped without a person choosing it. */
defineProps<{ open: boolean }>();
defineEmits<{ close: [] }>();
const qc = useQueryClient();
const failed = computed(() => outbox.items.filter((i) => i.status === 'failed'));
const pending = computed(() => outbox.items.filter((i) => i.status === 'pending'));
const last = computed(() => net.lastSyncAt ? t('off.lastSync', { time: new Date(net.lastSyncAt).toLocaleString() }) : t('off.never'));
const what = (i: { method: string; path: string }) => `${i.method} ${i.path.replace(/^\/outlets\/[^/]+/, '').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '…')}`;
async function again(seq: string) { await retry(seq); if (await probe()) await syncNow(qc); }
</script>

<template>
  <Sheet :open="open" :title="t('off.title')" @close="$emit('close')">
    <p class="mb-3 text-sm text-ink-2">{{ last }}</p>
    <p v-if="!outbox.items.length" class="py-6 text-center text-ink-2">{{ t('off.empty') }}</p>
    <template v-if="failed.length">
      <p class="mb-2 text-sm font-medium text-danger">{{ t('off.failedIntro') }}</p>
      <ul class="mb-4 space-y-2">
        <li v-for="i in failed" :key="i.seq" class="rounded-ctl border border-line p-3">
          <p class="break-all font-mono text-xs text-ink-2">{{ what(i) }}</p><p class="text-sm">{{ i.error }}</p>
          <div class="mt-2 flex gap-2"><Btn variant="secondary" @click="again(i.seq)">{{ t('off.retry') }}</Btn><Btn variant="ghost" @click="remove(i.seq)">{{ t('off.discard') }}</Btn></div>
        </li>
      </ul>
    </template>
    <template v-if="pending.length">
      <p class="mb-2 text-sm text-ink-2">{{ t('off.intro') }}</p>
      <ul class="space-y-1"><li v-for="i in pending" :key="i.seq" class="break-all font-mono text-xs text-ink-2">{{ what(i) }}</li></ul>
      <Btn class="mt-3 w-full" variant="secondary" @click="again(pending[0]!.seq)">{{ t('off.retry') }}</Btn>
    </template>
  </Sheet>
</template>
