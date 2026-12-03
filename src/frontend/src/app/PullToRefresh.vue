<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import { ArrowDown, Loader2 } from 'lucide-vue-next';
import { refreshMe } from '../features/auth/api.ts';
import { PULL_TRIGGER, watchPull } from '../shared/lib/pull.ts';
import { probe, syncNow } from '../shared/offline/sync.ts';
import { pendingCount } from '../shared/offline/outbox.ts';
import { loadLatest } from '../shared/lib/updates.ts';
import { toast } from '../shared/lib/toast.ts';
import { t } from '../shared/i18n/index.ts';

/** Pull down on any screen: send what is waiting on this device, then load the newest version of the app with fresh data. */
const qc = useQueryClient();
const distance = ref(0), busy = ref(false);
const ready = computed(() => distance.value >= PULL_TRIGGER);

async function refresh() {
  busy.value = true;
  try {
    if (!await probe()) { toast(t('off.needsNet'), 'info'); return; }
    await syncNow(qc);
    // Reading now would put the server's older copy over work that has not reached it yet.
    if (pendingCount.value) { toast(t('ptr.pending'), 'info'); return; }
    await globalThis.caches?.delete('menu').catch(() => false); // the worker answers the menu from its own copy first (vite.config.ts)
    await Promise.allSettled([qc.refetchQueries({ type: 'active' }), refreshMe()]);
    await loadLatest();
  } finally { busy.value = false; }
}
onBeforeUnmount(watchPull({ enabled: () => !busy.value, move: (d) => { distance.value = d; }, release: (d) => { distance.value = 0; if (d >= PULL_TRIGGER) void refresh(); } }));
</script>

<template>
  <div v-if="distance || busy" class="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-50 flex justify-center" role="status">
    <span class="flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold shadow-lg" :style="{ transform: busy ? undefined : `translateY(${distance / 2}px)` }">
      <Loader2 v-if="busy" class="size-5 animate-spin text-accent-strong" aria-hidden="true" />
      <ArrowDown v-else class="size-5 text-accent-strong transition-transform" :class="ready ? 'rotate-180' : ''" aria-hidden="true" />
      {{ t(busy ? 'ptr.busy' : ready ? 'ptr.release' : 'ptr.pull') }}
    </span>
  </div>
</template>
