<script setup lang="ts">
import { computed } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import { Settings } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import ToastHost from '../shared/ui/ToastHost.vue';
import ApprovalSheet from '../shared/ui/ApprovalSheet.vue';
import ChartTip from '../shared/charts/ChartTip.vue';
import PrintHost from '../shared/print/PrintHost.vue';
import ConnectionPill from './ConnectionPill.vue';
import Sidebar from './Sidebar.vue';
import { MORE, NAV } from './nav.ts';
import { t } from '../shared/i18n/index.ts';
import { role, session } from '../shared/lib/session.ts';

const route = useRoute();
const showShell = computed(() => !route.meta.bare && !!session.me);
// Role decides which destinations exist, so nobody sees buttons that would only say "no".
const phoneItems = computed(() => [...NAV.filter((n) => n.phone && (!n.min || (role() && roleAtLeast(role()!, n.min)))), MORE]);
</script>

<template>
  <div v-if="showShell" class="lg:flex">
    <Sidebar />
    <div class="min-w-0 flex-1">
      <header class="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur lg:px-8">
        <span class="font-semibold lg:hidden">{{ session.me?.outlets[0]?.name }}</span>
        <h1 class="hidden text-xl font-bold tracking-tight lg:block">{{ route.meta.title ? t(route.meta.title) : '' }}</h1>
        <div class="flex items-center gap-2">
          <ConnectionPill />
          <RouterLink to="/settings" class="btn btn-ghost !min-h-11 !px-2.5" :aria-label="t('set.title')" :title="t('set.title')" active-class="!bg-accent-soft !text-accent-strong"><Settings class="size-5" aria-hidden="true" /></RouterLink>
        </div>
      </header>
      <RouterView />
    </div>
  </div>
  <RouterView v-else />
  <nav v-if="showShell" class="fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden" :style="{ gridTemplateColumns: `repeat(${phoneItems.length}, 1fr)` }" aria-label="Main">
    <RouterLink v-for="n in phoneItems" :key="n.to" :to="n.to" class="flex min-h-16 flex-col items-center justify-center gap-0.5 text-sm text-ink-2" active-class="!text-accent-strong font-semibold">
      <component :is="n.icon" class="size-6" aria-hidden="true" />{{ t(n.label) }}
    </RouterLink>
  </nav>
  <ToastHost />
  <ApprovalSheet />
  <ChartTip />
  <PrintHost />
</template>
