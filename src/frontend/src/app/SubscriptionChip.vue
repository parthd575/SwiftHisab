<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import Chip from '../shared/ui/Chip.vue';
import { needsAttention, subView, useSubscription } from '../features/settings/subscription.ts';
import { t } from '../shared/i18n/index.ts';

/** Plan status at a glance, until the banner takes over saying it; tapping it opens the subscription page. `compact` is the phone header version (icon + days only). */
defineProps<{ compact?: boolean }>();
const sub = useSubscription();
const v = computed(() => (sub.data.value && !needsAttention(sub.data.value) ? subView(sub.data.value) : null));
</script>

<template>
  <RouterLink v-if="v" to="/settings/subscription" class="inline-flex min-h-11 min-w-0 max-w-full items-center rounded-full" :title="t('sub.title')" :aria-label="`${t('sub.title')}: ${v.text}`">
    <Chip :tone="v.tone" :icon="v.icon" class="min-w-0 max-w-full"><span class="truncate">{{ compact ? v.short : v.text }}</span></Chip>
  </RouterLink>
</template>
