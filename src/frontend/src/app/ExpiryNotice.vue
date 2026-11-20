<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Hourglass } from 'lucide-vue-next';
import Sheet from '../shared/ui/Sheet.vue';
import Btn from '../shared/ui/Btn.vue';
import SupportContact from '../shared/ui/SupportContact.vue';
import { subView, useSubscription } from '../features/settings/subscription.ts';
import { session } from '../shared/lib/session.ts';
import { t } from '../shared/i18n/index.ts';

/**
 * In the last 7 days every signed-in person (owner, manager, cashier, captain) sees this once per day, on their first screen after
 * signing in. Staff who are not the owner can pass it on; it never blocks work for more than one tap.
 */
const WARN_DAYS = 7;
const sub = useSubscription();
const open = ref(false);
const key = () => `pos.subSeen.${session.me?.id}`;
const read = () => { try { return localStorage.getItem(key()); } catch { return null; } };
const view = computed(() => (sub.data.value ? subView(sub.data.value) : null));

// "Today" is the server's date, so changing the tablet's clock cannot bring the reminder back or hide it.
watch([() => sub.data.value, () => session.me?.id], ([s, id]) => {
  if (!s || !id || s.status === 'expired' || (s.status !== 'grace' && s.daysLeft > WARN_DAYS)) return;
  if (read() !== s.today) open.value = true;
}, { immediate: true });

function dismiss() {
  open.value = false;
  try { if (sub.data.value) localStorage.setItem(key(), sub.data.value.today); } catch { /* private mode: it will simply show again */ }
}
</script>

<template>
  <Sheet :open="open" :title="t('sub.notice.title')" @close="dismiss">
    <div v-if="view" class="space-y-4">
      <p class="flex items-center gap-2 text-lg font-bold" :class="view.tone === 'danger' ? 'text-danger' : 'text-accent-strong'"><Hourglass class="size-6 shrink-0" aria-hidden="true" />{{ view.text }}</p>
      <p>{{ t('sub.notice.body') }}</p>
      <SupportContact />
      <p class="text-sm text-ink-2">{{ t('sub.notice.staff') }}</p>
      <Btn variant="primary" lg class="w-full" @click="dismiss">{{ t('sub.notice.ok') }}</Btn>
    </div>
  </Sheet>
</template>
