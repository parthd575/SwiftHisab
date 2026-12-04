<script setup lang="ts" generic="T">
import { computed } from 'vue';
import type { UseQueryReturnType } from '@tanstack/vue-query';
import { CircleAlert, Inbox } from 'lucide-vue-next';
import type { Component } from 'vue';
import { t } from '../i18n/index.ts';
import { errorMessage } from '../api/action.ts';
import Btn from './Btn.vue';

/** One place for loading / error / empty so no screen re-implements them (or forgets one). */
const props = defineProps<{ q: UseQueryReturnType<T, Error>; isEmpty?: (d: T) => boolean; empty?: string; hint?: string; icon?: Component }>();
const data = computed(() => props.q.data.value as T | undefined);
</script>

<template>
  <div v-if="q.isPending.value" class="space-y-3" aria-busy="true" :aria-label="t('common.loading')">
    <div v-for="i in 4" :key="i" class="h-20 animate-pulse rounded-card bg-sunk" />
  </div>
  <div v-else-if="q.isError.value && data === undefined" class="card flex flex-col items-center gap-3 p-8 text-center" role="alert">
    <CircleAlert class="size-8 text-danger" aria-hidden="true" />
    <p>{{ errorMessage(q.error.value) }}</p>
    <Btn @click="q.refetch()">{{ t('common.retry') }}</Btn>
  </div>
  <div v-else-if="data !== undefined && isEmpty?.(data)" class="flex flex-col items-center p-10 text-center">
    <span class="mb-3 grid size-16 place-items-center lit tone-accent rounded-ctl text-accent-strong"><component :is="icon ?? Inbox" class="size-8" aria-hidden="true" /></span>
    <p class="font-semibold">{{ empty }}</p>
    <p v-if="hint" class="text-ink-2">{{ hint }}</p>
    <slot name="empty" />
  </div>
  <slot v-else-if="data !== undefined" :data="data" />
</template>
