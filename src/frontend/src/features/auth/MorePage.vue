<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronRight, LogOut, Settings } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import Btn from '../../shared/ui/Btn.vue';
import { lang, setLang, t, type Lang } from '../../shared/i18n/index.ts';
import { role, session } from '../../shared/lib/session.ts';
import { useTheme } from '../../shared/lib/prefs.ts';
import { navItems } from '../../app/nav.ts';
import { logout } from './api.ts';

const router = useRouter();
/** Everything the bottom bar has no room for, so a phone reaches the same screens as the desktop sidebar. */
const rest = computed(() => navItems.value.filter((n) => !n.phone && (!n.min || (role() && roleAtLeast(role()!, n.min)))));
const links = computed(() => [...rest.value.map((n) => ({ to: n.to, label: n.label, icon: n.icon })), { to: '/settings', label: 'set.title' as const, icon: Settings }]);
const { dark, toggle: toggleTheme } = useTheme();
const LANGS: [Lang, string][] = [['en', 'English'], ['gu', 'ગુજરાતી'], ['hi', 'हिन्दी']];
async function signOut() { if (await logout()) router.replace('/login'); }
</script>

<template>
  <main class="page space-y-4">
    <section class="card p-5">
      <p class="font-display text-2xl font-semibold leading-tight">{{ session.me?.name }}</p>
      <p class="text-ink-2">{{ session.me ? t(`mg.role.${session.me.role}`) : "" }}</p>
    </section>
    <section class="card divide-y divide-line">
      <p class="label !mb-0 p-4 pb-2">{{ t('mg.manage') }}</p>
      <RouterLink v-for="m in links" :key="m.to" :to="m.to" class="flex min-h-14 items-center gap-3 px-4">
        <component :is="m.icon" class="size-6 text-accent-strong" aria-hidden="true" /><span class="flex-1 font-medium">{{ t(m.label) }}</span><ChevronRight class="size-5 text-ink-2" aria-hidden="true" />
      </RouterLink>
    </section>
    <section class="card space-y-3 p-4">
      <p class="label">{{ t('more.language') }}</p>
      <div class="flex gap-2"><Btn v-for="[c, l] in LANGS" :key="c" :variant="lang === c ? 'selected' : 'secondary'" class="flex-1" @click="setLang(c)">{{ l }}</Btn></div>
      <Btn class="w-full" @click="toggleTheme">{{ t('more.theme') }}: {{ dark ? 'On' : 'Off' }}</Btn>
    </section>
    <Btn variant="secondary" class="w-full" @click="signOut"><LogOut class="size-5" aria-hidden="true" />{{ t('more.signout') }}</Btn>
  </main>
</template>
