<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { LogOut, Settings } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import { navItems, settingsDigit } from './nav.ts';
import { homePath } from '../shared/lib/profile.ts';
import BrandMark from '../shared/ui/BrandMark.vue';
import { BRAND } from '../shared/brand.ts';
import { t, type Key } from '../shared/i18n/index.ts';
import { menuOpen } from '../shared/lib/prefs.ts';
import { role, session } from '../shared/lib/session.ts';
import { logout } from '../features/auth/api.ts';

const router = useRouter();
const allowed = computed(() => navItems.value.filter((n) => !n.min || (role() && roleAtLeast(role()!, n.min))));
const groups = computed(() => (['operate', 'insights', 'manage'] as const).map((g) => ({ g, items: allowed.value.filter((n) => n.group === g) })).filter((x) => x.items.length));
// Motion plays only when the menu is opened or closed, not each time a page brings the menu back.
const motion = ref('');
watch(menuOpen, (open) => { motion.value = open ? 'rail-opening' : 'rail-closing'; });
async function signOut() { if (await logout()) router.replace('/login'); }
</script>

<template>
  <!-- A slim rail: icon over word, always in the same place. The width it saves goes to tables and products. Opened, it is a wide list. -->
  <aside class="sticky top-0 hidden h-dvh shrink-0 overflow-hidden border-r border-line bg-surface transition-[width] duration-200 ease-[cubic-bezier(.23,1,.32,1)] lg:block" :class="[menuOpen ? 'rail-wide w-56' : 'w-24', motion]">
    <!-- Takes its final width at once, so the contents hold still while the edge slides over them. -->
    <div class="flex h-full flex-col" :class="menuOpen ? 'w-[calc(14rem-1px)]' : 'w-[calc(6rem-1px)]'">
    <RouterLink :to="homePath()" class="rail-logo flex h-14 shrink-0 items-center" :class="menuOpen ? 'px-3.5' : 'justify-center'" :aria-label="BRAND" :title="BRAND"><BrandMark :wordmark="menuOpen" /></RouterLink>
    <nav class="min-h-0 flex-1 overflow-y-auto px-1.5 [scrollbar-width:none]" aria-label="Main">
      <div v-for="grp in groups" :key="grp.g" class="space-y-0.5 border-line py-1.5 not-first:border-t" role="group" :aria-label="t(`nav.${grp.g}` as Key)">
        <RouterLink v-for="n in grp.items" :key="n.to" :to="n.to" class="rail" active-class="rail-on" :title="n.digit ? `${t(n.label)} (Alt+${n.digit})` : t(n.label)">
          <component :is="n.icon" class="size-5.5 shrink-0" aria-hidden="true" /><span class="line-clamp-2 w-full break-words">{{ t(n.label) }}</span>
        </RouterLink>
      </div>
    </nav>
    <div class="space-y-0.5 border-t border-line px-1.5 py-1.5">
      <RouterLink to="/settings" class="rail" active-class="rail-on" :title="settingsDigit ? `${t('set.title')} (Alt+${settingsDigit})` : t('set.title')"><Settings class="size-5.5 shrink-0" aria-hidden="true" /><span>{{ t('set.title') }}</span></RouterLink>
      <button type="button" class="rail w-full" :title="session.me ? `${session.me.name}, ${t(`mg.role.${session.me.role}`)}` : undefined" @click="signOut"><LogOut class="size-5.5 shrink-0" aria-hidden="true" /><span>{{ t('more.signout') }}</span></button>
    </div>
    </div>
  </aside>
</template>
