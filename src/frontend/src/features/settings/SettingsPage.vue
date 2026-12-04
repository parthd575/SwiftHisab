<script setup lang="ts">
import { computed, type Component } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, ChevronRight } from 'lucide-vue-next';
import AppearanceSection from './AppearanceSection.vue';
import PasswordSection from './PasswordSection.vue';
import BusinessSection from './BusinessSection.vue';
import TaxSection from './TaxSection.vue';
import LicenceSection from './LicenceSection.vue';
import StockSection from './StockSection.vue';
import PrintSection from './PrintSection.vue';
import KitchenSection from './KitchenSection.vue';
import SubscriptionSection from './SubscriptionSection.vue';
import { settingsSections } from './sections.ts';
import { t } from '../../shared/i18n/index.ts';
import { useMedia } from '../../shared/lib/media.ts';

const PANELS: Record<string, Component> = { appearance: AppearanceSection, password: PasswordSection, business: BusinessSection, tax: TaxSection, licences: LicenceSection, stock: StockSection, print: PrintSection, kitchen: KitchenSection, subscription: SubscriptionSection };
const route = useRoute();
const desktop = useMedia('(min-width: 1024px)');
// On desktop the first section is always open; on a phone the list is the landing page and a section replaces it.
const current = computed(() => settingsSections.value.find((s) => s.id === route.params.section) ?? (desktop.value ? settingsSections.value[0] : undefined));
</script>

<template>
  <main class="page lg:grid lg:grid-cols-[15rem_1fr] lg:items-start lg:gap-8">
    <nav :class="current && !desktop ? 'hidden' : ''" :aria-label="t('set.title')" class="space-y-1 lg:sticky lg:top-20">
      <h1 class="mb-3 text-2xl font-bold lg:hidden">{{ t('set.title') }}</h1>
      <RouterLink v-for="s in settingsSections" :key="s.id" :to="`/settings/${s.id}`" class="card flex min-h-14 items-center gap-3 px-4 transition lg:min-h-11 lg:rounded-ctl lg:border-0 lg:bg-transparent lg:px-3 lg:shadow-none lg:hover:bg-sunk"
        :class="current?.id === s.id ? 'lg:!bg-accent-soft lg:!text-accent-strong lg:font-semibold' : 'lg:text-ink-2'">
        <component :is="s.icon" class="size-5 shrink-0 text-accent-strong lg:text-current" aria-hidden="true" /><span class="flex-1 font-medium">{{ t(s.label) }}</span><ChevronRight class="size-5 text-ink-2 lg:hidden" aria-hidden="true" />
      </RouterLink>
    </nav>
    <section v-if="current" class="min-w-0 space-y-4">
      <RouterLink to="/settings" class="btn btn-ghost -ml-2 lg:hidden"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('set.title') }}</RouterLink>
      <component :is="PANELS[current.id]" :key="current.id" />
    </section>
  </main>
</template>
