<script setup lang="ts">
import { computed, type Component } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, BadgeCheck, Boxes, ChevronRight, ChefHat, FileBadge, KeyRound, Palette, Percent, Printer, Store } from 'lucide-vue-next';
import { roleAtLeast, type BusinessType, type Role } from '@pos/shared';
import AppearanceSection from './AppearanceSection.vue';
import PasswordSection from './PasswordSection.vue';
import BusinessSection from './BusinessSection.vue';
import TaxSection from './TaxSection.vue';
import LicenceSection from './LicenceSection.vue';
import StockSection from './StockSection.vue';
import PrintSection from './PrintSection.vue';
import KitchenSection from './KitchenSection.vue';
import SubscriptionSection from './SubscriptionSection.vue';
import { t, type Key } from '../../shared/i18n/index.ts';
import { role, session } from '../../shared/lib/session.ts';
import { useMedia } from '../../shared/lib/media.ts';
import { businessType } from '../../shared/lib/profile.ts';

/** Appearance is personal (everyone); the rest configure the outlet (managers and owners). */
const SECTIONS: { id: string; label: Key; hint: Key; icon: Component; comp: Component; min?: Role; types?: BusinessType[]; when?: () => boolean }[] = [
  { id: 'appearance', label: 'set.appearance', hint: 'set.appearanceHint', icon: Palette, comp: AppearanceSection },
  // Only for people who sign in with email and password; a super admin acting as the business has none to change here.
  { id: 'password', label: 'pwd.title', hint: 'pwd.hint', icon: KeyRound, comp: PasswordSection, when: () => !!session.me?.email && !session.me.impersonating },
  { id: 'business', label: 'set.business', hint: 'set.businessHint', icon: Store, comp: BusinessSection, min: 'manager' },
  { id: 'tax', label: 'set.tax', hint: 'set.taxHint', icon: Percent, comp: TaxSection, min: 'manager' },
  { id: 'licences', label: 'set.licences', hint: 'set.licencesHint', icon: FileBadge, comp: LicenceSection, min: 'manager' },
  { id: 'stock', label: 'set.stock', hint: 'set.stockHint', icon: Boxes, comp: StockSection, min: 'manager', types: ['kirana'] },
  { id: 'print', label: 'set.print', hint: 'set.printHint', icon: Printer, comp: PrintSection, min: 'manager' },
  { id: 'kitchen', label: 'set.kitchen', hint: 'set.kitchenHint', icon: ChefHat, comp: KitchenSection, min: 'manager', types: ['restaurant'] },
  { id: 'subscription', label: 'sub.title', hint: 'sub.hint', icon: BadgeCheck, comp: SubscriptionSection, min: 'manager' },
];
const route = useRoute();
const desktop = useMedia('(min-width: 1024px)');
const allowed = computed(() => SECTIONS.filter((s) => (!s.min || (role() && roleAtLeast(role()!, s.min))) && (!s.types || s.types.includes(businessType())) && (!s.when || s.when())));
// On desktop the first section is always open; on a phone the list is the landing page and a section replaces it.
const current = computed(() => allowed.value.find((s) => s.id === route.params.section) ?? (desktop.value ? allowed.value[0] : undefined));
</script>

<template>
  <main class="page lg:grid lg:grid-cols-[15rem_1fr] lg:items-start lg:gap-8">
    <nav :class="current && !desktop ? 'hidden' : ''" :aria-label="t('set.title')" class="space-y-1 lg:sticky lg:top-20">
      <h1 class="mb-3 text-2xl font-bold lg:hidden">{{ t('set.title') }}</h1>
      <RouterLink v-for="s in allowed" :key="s.id" :to="`/settings/${s.id}`" class="card flex min-h-14 items-center gap-3 px-4 transition lg:min-h-11 lg:rounded-ctl lg:border-0 lg:bg-transparent lg:px-3 lg:shadow-none lg:hover:bg-sunk"
        :class="current?.id === s.id ? 'lg:!bg-accent-soft lg:!text-accent-strong lg:font-semibold' : 'lg:text-ink-2'">
        <component :is="s.icon" class="size-5 shrink-0 text-accent-strong lg:text-current" aria-hidden="true" /><span class="flex-1 font-medium">{{ t(s.label) }}</span><ChevronRight class="size-5 text-ink-2 lg:hidden" aria-hidden="true" />
      </RouterLink>
    </nav>
    <section v-if="current" class="min-w-0 space-y-4">
      <RouterLink to="/settings" class="btn btn-ghost -ml-2 lg:hidden"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('set.title') }}</RouterLink>
      <component :is="current.comp" :key="current.id" />
    </section>
  </main>
</template>
