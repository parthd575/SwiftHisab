<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { LogOut, Settings } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import { navItems, settingsDigit } from './nav.ts';
import { homePath } from '../shared/lib/profile.ts';
import SubscriptionChip from './SubscriptionChip.vue';
import Kbd from '../shared/ui/Kbd.vue';
import BrandMark from '../shared/ui/BrandMark.vue';
import { BRAND } from '../shared/brand.ts';
import { t, type Key } from '../shared/i18n/index.ts';
import { outletName, role, session } from '../shared/lib/session.ts';
import { logout } from '../features/auth/api.ts';

const router = useRouter();
const allowed = computed(() => navItems.value.filter((n) => !n.min || (role() && roleAtLeast(role()!, n.min))));
const groups = computed(() => (['operate', 'insights', 'manage'] as const).map((g) => ({ g, items: allowed.value.filter((n) => n.group === g) })).filter((x) => x.items.length));
const isManager = computed(() => !!role() && roleAtLeast(role()!, 'manager'));
const initials = computed(() => (session.me?.name ?? '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase());
async function signOut() { if (await logout()) router.replace('/login'); }
</script>

<template>
  <aside class="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface px-3 py-4 lg:flex">
    <div class="mb-6 px-2">
      <RouterLink :to="homePath()" class="inline-flex rounded-ctl" :aria-label="BRAND" :title="BRAND"><BrandMark /></RouterLink>
      <p class="mt-3 truncate rounded-ctl bg-sunk px-3 py-2 text-sm font-semibold" :title="outletName()">{{ outletName() }}</p>
      <SubscriptionChip v-if="isManager" class="mt-2" />
    </div>
    <nav class="flex-1 space-y-5 overflow-y-auto" aria-label="Main">
      <div v-for="grp in groups" :key="grp.g">
        <p class="eyebrow mb-1.5 px-3">{{ t(`nav.${grp.g}` as Key) }}</p>
        <RouterLink v-for="n in grp.items" :key="n.to" :to="n.to" class="group relative flex min-h-11 items-center gap-3 rounded-ctl px-3 text-[15px] font-medium text-ink-2 transition hover:bg-sunk hover:text-ink"
          active-class="!bg-accent-soft !text-accent-strong">
          <component :is="n.icon" class="size-5 shrink-0" aria-hidden="true" /><span class="flex-1">{{ t(n.label) }}</span><Kbd v-if="n.digit" :keys="`alt+${n.digit}`" />
        </RouterLink>
      </div>
    </nav>
    <div class="mt-4 space-y-3 border-t border-line pt-4">
      <div class="flex items-center gap-3 rounded-ctl bg-sunk p-2">
        <span class="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-bold text-accent-strong" aria-hidden="true">{{ initials }}</span>
        <div class="min-w-0 flex-1"><p class="truncate text-sm font-semibold">{{ session.me?.name }}</p><p class="text-xs text-ink-2">{{ session.me ? t(`mg.role.${session.me.role}`) : "" }}</p></div>
        <button type="button" class="btn btn-ghost !min-h-9 !px-2" :aria-label="t('more.signout')" @click="signOut"><LogOut class="size-5" aria-hidden="true" /></button>
      </div>
      <RouterLink to="/settings" class="flex min-h-11 items-center gap-3 rounded-ctl px-3 text-[15px] font-medium text-ink-2 transition hover:bg-sunk hover:text-ink" active-class="!bg-accent-soft !text-accent-strong">
        <Settings class="size-5 shrink-0" aria-hidden="true" /><span class="flex-1">{{ t('set.title') }}</span><Kbd v-if="settingsDigit" :keys="`alt+${settingsDigit}`" />
      </RouterLink>
    </div>
  </aside>
</template>
