<script setup lang="ts">
import Btn from './Btn.vue';
import { t } from '../i18n/index.ts';

/** A settings group: heading, description, fields, one Save. */
defineProps<{ title: string; hint?: string; busy?: boolean; noSave?: boolean }>();
defineEmits<{ submit: [] }>();
</script>

<template>
  <form class="card space-y-4 p-4 lg:p-6" novalidate @submit.prevent="$emit('submit')">
    <header><h2 class="text-lg font-semibold">{{ title }}</h2><p v-if="hint" class="text-sm text-ink-2">{{ hint }}</p></header>
    <slot />
    <Btn v-if="!noSave" type="submit" variant="primary" class="w-full sm:w-auto" :loading="busy">{{ t('common.save') }}</Btn>
  </form>
</template>
