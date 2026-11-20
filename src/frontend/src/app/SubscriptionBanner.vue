<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { Eye, Hourglass, TriangleAlert } from 'lucide-vue-next';
import SupportContact from '../shared/ui/SupportContact.vue';
import { daysText, needsAttention, subView, useSubscription } from '../features/settings/subscription.ts';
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

// Full-screen pages (order, kitchen) size themselves to the viewport; they subtract this so the banner never causes a scrollbar.
const el = ref<HTMLElement>();
const root = document.documentElement;
let ro: ResizeObserver | undefined;
watch(el, (e) => { ro?.disconnect(); if (e) { ro = new ResizeObserver(() => root.style.setProperty('--banner-h', `${e.offsetHeight}px`)); ro.observe(e); } else root.style.removeProperty('--banner-h'); });
onBeforeUnmount(() => { ro?.disconnect(); root.style.removeProperty('--banner-h'); });
</script>

<template>
  <div v-if="s && view" ref="el" role="status" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm lg:px-8" :class="bad ? 'bg-danger text-white' : 'bg-accent-soft text-accent-strong'">
    <component :is="s.status === 'expired' ? Eye : bad ? TriangleAlert : Hourglass" class="size-5 shrink-0" aria-hidden="true" />
    <p class="min-w-0 flex-1 font-semibold">{{ text }} <RouterLink to="/settings/subscription" class="underline underline-offset-2">{{ t('sub.title') }}</RouterLink></p>
    <SupportContact small />
  </div>
</template>
