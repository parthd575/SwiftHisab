<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import { Search, Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-vue-next';
import { menuOpen, toggleMenu, useTheme } from '../shared/lib/prefs.ts';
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
import PullToRefresh from './PullToRefresh.vue';
import Kbd from '../shared/ui/Kbd.vue';
import { useShell } from './useShell.ts';
import { useNavAnchor } from './useNavAnchor.ts';
import { announcement, paletteOpen } from '../shared/lib/shortcuts.ts';
import Sidebar from './Sidebar.vue';
import { MORE, navItems } from './nav.ts';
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
const { dark, toggle: toggleTheme } = useTheme();
const navShift = useNavAnchor(navEl);
const phoneItems = computed(() => [...navItems.value.filter((n) => n.phone && (!n.min || (role() && roleAtLeast(role()!, n.min)))), MORE]);
</script>

<template>
  <a href="#" class="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60]" @click.prevent="skip">{{ t('sc.skip') }}</a>
  <div v-if="showShell" class="lg:flex">
    <Sidebar id="side-menu" />
    <div class="min-w-0 flex-1">
      <div class="sticky top-0 z-30">
      <ImpersonationBanner />
      <SubscriptionBanner />
      <!-- One line at every width: where you are, whether it is saved, and search. -->
      <header class="flex h-14 items-center gap-2 border-b border-line bg-surface px-4 lg:pl-2 lg:pr-5">
        <button type="button" class="btn btn-ghost !min-h-11 !min-w-11 shrink-0 !px-0 max-lg:!hidden" :aria-label="t(menuOpen ? 'nav.closeMenu' : 'nav.openMenu')" :title="t(menuOpen ? 'nav.closeMenu' : 'nav.openMenu')" :aria-expanded="menuOpen" aria-controls="side-menu" @click="toggleMenu"><component :is="menuOpen ? PanelLeftClose : PanelLeftOpen" class="size-5" aria-hidden="true" /></button>
        <h1 v-if="route.meta.title" class="hidden shrink-0 text-xl font-bold lg:block">{{ t(route.meta.title) }}</h1>
        <p class="min-w-0 flex-1 truncate font-semibold lg:font-normal lg:text-ink-2" :title="outletName()">{{ outletName() }}</p>
        <SubscriptionChip v-if="role() && roleAtLeast(role()!, 'manager')" compact class="lg:hidden" />
        <SubscriptionChip v-if="role() && roleAtLeast(role()!, 'manager')" class="max-lg:hidden" />
        <ConnectionPill />
        <button type="button" class="btn btn-ghost !min-h-11 !min-w-11 shrink-0 !px-0 max-lg:!hidden" :aria-label="t('more.theme')" :title="t('more.theme')" :aria-pressed="dark" @click="toggleTheme"><component :is="dark ? Sun : Moon" class="size-5" aria-hidden="true" /></button>
        <button type="button" class="btn btn-secondary !min-h-11 shrink-0 gap-2 !px-3" :aria-label="t('sc.searchLabel')" :title="t('sc.search.open')" @click="paletteOpen = true">
          <Search class="size-5" aria-hidden="true" /><span class="hidden font-normal text-ink-2 lg:inline">{{ t('sc.searchLabel') }}</span><Kbd keys="/" />
        </button>
      </header>
      </div>
      <RouterView />
    </div>
  </div>
  <template v-else><ImpersonationBanner /><SubscriptionBanner v-if="session.me" /><RouterView /></template>
  <nav v-if="showShell" ref="navEl" class="fixed inset-x-0 bottom-0 z-30 grid will-change-transform border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden" :style="{ gridTemplateColumns: `repeat(${phoneItems.length}, 1fr)`, transform: navShift ? `translateY(${navShift}px)` : undefined }" aria-label="Main">
    <RouterLink v-for="n in phoneItems" :key="n.to" :to="n.to" class="flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium text-ink-2" active-class="nav-on">
      <span class="grid h-8 w-14 place-items-center rounded-full"><component :is="n.icon" class="size-6" aria-hidden="true" /></span>{{ t(n.label) }}
    </RouterLink>
  </nav>
  <PullToRefresh v-if="showShell" />
  <ToastHost />
  <p class="sr-only" role="status" aria-live="polite">{{ announcement }}</p>
  <CommandPalette />
  <ShortcutsSheet />
  <ExpiryNotice v-if="showShell" />
  <ApprovalSheet />
  <ChartTip />
  <PrintHost />
</template>
