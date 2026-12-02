<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import { Search, Settings } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import ToastHost from '../shared/ui/ToastHost.vue';
import ApprovalSheet from '../shared/ui/ApprovalSheet.vue';
import ChartTip from '../shared/charts/ChartTip.vue';
import PrintHost from '../shared/print/PrintHost.vue';
import ConnectionPill from './ConnectionPill.vue';
import SubscriptionChip from './SubscriptionChip.vue';
import CommandPalette from './CommandPalette.vue';
import ShortcutsSheet from './ShortcutsSheet.vue';
import ExpiryNotice from './ExpiryNotice.vue';
import SubscriptionBanner from './SubscriptionBanner.vue';
import ImpersonationBanner from './ImpersonationBanner.vue';
import Kbd from '../shared/ui/Kbd.vue';
import { useShell } from './useShell.ts';
import { useNavAnchor } from './useNavAnchor.ts';
import { announcement, paletteOpen } from '../shared/lib/shortcuts.ts';
import Sidebar from './Sidebar.vue';
import { MORE, navItems, settingsDigit } from './nav.ts';
import { t } from '../shared/i18n/index.ts';
import { outletName, role, session } from '../shared/lib/session.ts';

const route = useRoute();
const router = useRouter();
useShell();
// A cleared session (expired, or cut off by an ended subscription) always lands on the login screen.
watch(() => session.me, (me) => { if (!me && !route.meta.public && !route.meta.admin) router.replace({ path: '/login', query: { next: route.fullPath } }); });
// First Tab on any page offers this: keyboard users skip the sidebar and header and land on the page itself.
function skip() { const m = document.querySelector<HTMLElement>('main'); m?.setAttribute('tabindex', '-1'); m?.focus(); }
const showShell = computed(() => !route.meta.bare && !!session.me);
// Role decides which destinations exist, so nobody sees buttons that would only say "no".
const navEl = ref<HTMLElement | null>(null);
const navShift = useNavAnchor(navEl);
const phoneItems = computed(() => [...navItems.value.filter((n) => n.phone && (!n.min || (role() && roleAtLeast(role()!, n.min)))), MORE]);
</script>

<template>
  <a href="#" class="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60]" @click.prevent="skip">{{ t('sc.skip') }}</a>
  <div v-if="showShell" class="lg:flex">
    <Sidebar />
    <div class="min-w-0 flex-1">
      <div class="sticky top-0 z-30">
      <ImpersonationBanner />
      <SubscriptionBanner />
      <header class="flex min-h-14 items-center justify-between gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur lg:px-8">
        <!-- Phone: the business name gets its own line (full width), with plan and sync status beneath it. -->
        <span class="flex min-w-0 flex-1 flex-col gap-1 py-1.5 lg:hidden"><span class="truncate text-base font-semibold leading-tight" :title="outletName()">{{ outletName() }}</span>
          <span class="flex items-center gap-1.5"><SubscriptionChip v-if="role() && roleAtLeast(role()!, 'manager')" compact /><ConnectionPill /></span></span>
        <h1 class="hidden text-xl font-bold tracking-tight lg:block">{{ route.meta.title ? t(route.meta.title) : '' }}</h1>
        <div class="flex shrink-0 items-center gap-2">
          <span class="hidden lg:contents"><ConnectionPill /></span>
          <button type="button" class="btn btn-secondary !min-h-11 gap-2 !px-3" :aria-label="t('sc.searchLabel')" :title="t('sc.search.open')" @click="paletteOpen = true">
            <Search class="size-5" aria-hidden="true" /><span class="hidden font-normal text-ink-2 lg:inline">{{ t('sc.searchLabel') }}</span><Kbd keys="/" />
          </button>
          <RouterLink to="/settings" class="btn btn-ghost !min-h-11 !px-2.5 max-lg:hidden" :aria-label="t('set.title')" :title="settingsDigit ? `${t('set.title')} (Alt+${settingsDigit})` : t('set.title')" active-class="!bg-accent-soft !text-accent-strong"><Settings class="size-5" aria-hidden="true" /></RouterLink>
        </div>
      </header>
      </div>
      <RouterView />
    </div>
  </div>
  <template v-else><ImpersonationBanner /><SubscriptionBanner v-if="session.me" /><RouterView /></template>
  <nav v-if="showShell" ref="navEl" class="fixed inset-x-0 bottom-0 z-30 grid will-change-transform border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden" :style="{ gridTemplateColumns: `repeat(${phoneItems.length}, 1fr)`, transform: navShift ? `translateY(${navShift}px)` : undefined }" aria-label="Main">
    <RouterLink v-for="n in phoneItems" :key="n.to" :to="n.to" class="flex min-h-16 flex-col items-center justify-center gap-0.5 text-sm text-ink-2" active-class="!text-accent-strong font-semibold">
      <component :is="n.icon" class="size-6" aria-hidden="true" />{{ t(n.label) }}
    </RouterLink>
  </nav>
  <ToastHost />
  <p class="sr-only" role="status" aria-live="polite">{{ announcement }}</p>
  <CommandPalette />
  <ShortcutsSheet />
  <ExpiryNotice v-if="showShell" />
  <ApprovalSheet />
  <ChartTip />
  <PrintHost />
</template>
