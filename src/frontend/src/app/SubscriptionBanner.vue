<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { Eye, Hourglass, Phone, TriangleAlert } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import Sheet from '../shared/ui/Sheet.vue';
import SupportContact from '../shared/ui/SupportContact.vue';
import { daysText, needsAttention, subView, useSubscription } from '../features/settings/subscription.ts';
import { role } from '../shared/lib/session.ts';
import { t } from '../shared/i18n/index.ts';

/** Always visible to everyone (no dismiss) in the last 7 days, in grace and when view-only. Calm amber first, red once it has ended. */
const sub = useSubscription();
const s = computed(() => (sub.data.value && needsAttention(sub.data.value) ? sub.data.value : null));
const view = computed(() => (s.value ? subView(s.value) : null));
const text = computed(() => {
  const x = s.value, v = view.value;
  if (!x || !v) return '';
  if (x.status === 'expired') return t('sub.banner.readOnly');
  if (x.status === 'grace') return t('sub.banner.grace', { days: daysText(x.graceDaysLeft) });
  return t('sub.banner.soon', { text: v.text });
});
const bad = computed(() => view.value?.tone === 'danger');
const canManageSub = computed(() => !!role() && roleAtLeast(role()!, 'manager'));
const contactOpen = ref(false);

// Full-screen pages (order, kitchen) size themselves to the viewport; they subtract this so the banner never causes a scrollbar.
const el = ref<HTMLElement>();
const root = document.documentElement;
let ro: ResizeObserver | undefined;
watch(el, (e) => { ro?.disconnect(); if (e) { ro = new ResizeObserver(() => root.style.setProperty('--banner-h', `${e.offsetHeight}px`)); ro.observe(e); } else root.style.removeProperty('--banner-h'); });
onBeforeUnmount(() => { ro?.disconnect(); root.style.removeProperty('--banner-h'); });
</script>

<template>
  <div v-if="s && view" ref="el" role="status" class="flex items-center gap-3 px-4 py-1.5 text-xs sm:text-sm lg:px-8" :class="bad ? 'bg-danger text-white' : 'bg-accent-soft text-accent-strong'">
    <component :is="s.status === 'expired' ? Eye : bad ? TriangleAlert : Hourglass" class="size-10 shrink-0 sm:size-6" aria-hidden="true" />
    <p class="min-w-0 flex-1 leading-snug font-semibold">
      {{ text }}
      <span class="ml-1 inline-flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <button type="button" class="inline-flex items-center gap-1 underline underline-offset-2" @click="contactOpen = true"><Phone class="size-3.5" aria-hidden="true" />{{ t('sub.contactUs') }}</button>
        <RouterLink v-if="canManageSub" to="/settings/subscription" class="underline underline-offset-2">{{ t('sub.title') }}</RouterLink>
      </span>
    </p>
  </div>
  <Sheet :open="contactOpen" :title="t('sub.contactUs')" @close="contactOpen = false">
    <div v-if="s && view" class="space-y-4">
      <p class="font-semibold" :class="bad ? 'text-danger' : 'text-accent-strong'">{{ view.text }}</p>
      <p class="text-sm text-ink-2">{{ s.status === 'expired' ? t('sub.expired.owner') : t('sub.contact') }}</p>
      <SupportContact />
      <RouterLink v-if="canManageSub" to="/settings/subscription" class="btn btn-primary w-full" @click="contactOpen = false">{{ t('sub.mySubscription') }}</RouterLink>
    </div>
  </Sheet>
</template>
