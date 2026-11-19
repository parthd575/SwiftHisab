<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { LogOut, Moon, Sun } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import { NAV } from './nav.ts';
import BrandMark from '../shared/ui/BrandMark.vue';
import { lang, setLang, t, type Key, type Lang } from '../shared/i18n/index.ts';
import { role, session } from '../shared/lib/session.ts';
import { useTheme } from '../shared/lib/prefs.ts';
import { logout } from '../features/auth/api.ts';

const router = useRouter();
const { dark, toggle } = useTheme();
const allowed = computed(() => NAV.filter((n) => !n.min || (role() && roleAtLeast(role()!, n.min))));
const groups = computed(() => (['operate', 'insights', 'manage'] as const).map((g) => ({ g, items: allowed.value.filter((n) => n.group === g) })).filter((x) => x.items.length));
const initials = computed(() => (session.me?.name ?? '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase());
const LANGS: [Lang, string][] = [['en', 'EN'], ['gu', 'ગુ'], ['hi', 'हि']];
async function signOut() { await logout(); router.replace('/login'); }
</script>

<template>
  <aside class="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface px-3 py-4 lg:flex">
    <div class="mb-6 px-2">
      <BrandMark />
      <p class="mt-3 truncate rounded-ctl bg-sunk px-3 py-2 text-sm font-semibold">{{ session.me?.outlets[0]?.name }}</p>
    </div>
    <nav class="flex-1 space-y-5 overflow-y-auto" aria-label="Main">
      <div v-for="grp in groups" :key="grp.g">
        <p class="eyebrow mb-1.5 px-3">{{ t(`nav.${grp.g}` as Key) }}</p>
        <RouterLink v-for="n in grp.items" :key="n.to" :to="n.to" class="group relative flex min-h-11 items-center gap-3 rounded-ctl px-3 text-[15px] font-medium text-ink-2 transition hover:bg-sunk hover:text-ink"
          active-class="!bg-accent-soft !text-accent-strong">
          <component :is="n.icon" class="size-5 shrink-0" aria-hidden="true" />{{ t(n.label) }}
        </RouterLink>
      </div>
    </nav>
    <div class="mt-4 space-y-3 border-t border-line pt-4">
      <div class="flex items-center gap-1" role="group" aria-label="Language">
        <button v-for="[c, l] in LANGS" :key="c" type="button" class="btn !min-h-9 flex-1 !px-0 text-sm" :class="lang === c ? 'bg-sunk text-ink' : 'btn-ghost'" @click="setLang(c)">{{ l }}</button>
        <button type="button" class="btn btn-ghost !min-h-9 !px-2.5" :aria-label="t('more.theme')" @click="toggle"><component :is="dark ? Sun : Moon" class="size-5" aria-hidden="true" /></button>
      </div>
      <div class="flex items-center gap-3 rounded-ctl bg-sunk p-2">
        <span class="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-bold text-accent-strong" aria-hidden="true">{{ initials }}</span>
        <div class="min-w-0 flex-1"><p class="truncate text-sm font-semibold">{{ session.me?.name }}</p><p class="text-xs capitalize text-ink-2">{{ session.me?.role }}</p></div>
        <button type="button" class="btn btn-ghost !min-h-9 !px-2" :aria-label="t('more.signout')" @click="signOut"><LogOut class="size-5" aria-hidden="true" /></button>
      </div>
    </div>
  </aside>
</template>
