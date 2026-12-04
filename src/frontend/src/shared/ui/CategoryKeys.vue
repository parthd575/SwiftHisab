<script setup lang="ts">
import { deptStyle, hueOf } from '../lib/department.ts';
import { localName, t } from '../i18n/index.ts';
import { pictogram } from '../lib/pictogram.ts';
import type { Category } from '../api/types.ts';

/** Category tabs in their key colours. They scroll sideways on a phone and wrap where there is room. */
defineProps<{ categories: Category[]; modelValue: string }>();
defineEmits<{ 'update:modelValue': [id: string] }>();
const tab = 'inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-ctl pr-4 font-semibold transition active:scale-[.97]';
const tone = (on: boolean) => (on ? 'bg-pick text-pick-ink' : 'bg-surface shadow-[var(--lift)]');
</script>

<template>
  <div class="flex gap-2 overflow-x-auto pb-4 pt-1 -mb-3 lg:mb-0 lg:flex-wrap lg:overflow-visible lg:py-0" role="tablist" :aria-label="t('vend.category')">
    <button type="button" role="tab" :aria-selected="modelValue === 'all'" :class="[tab, tone(modelValue === 'all')]" class="pl-4" @click="$emit('update:modelValue', 'all')">{{ t('order.all') }}</button>
    <button v-for="c in categories" :key="c.id" type="button" role="tab" :aria-selected="modelValue === c.id" :style="deptStyle(hueOf(categories, c.id))" :class="[tab, tone(modelValue === c.id)]" class="pl-2.5" @click="$emit('update:modelValue', c.id)">
      <span class="dept grid size-6 place-items-center rounded-ctl" aria-hidden="true"><component :is="pictogram(c.name)" class="size-3.5" /></span>{{ localName(c) }}
    </button>
  </div>
</template>
