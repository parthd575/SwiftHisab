<script setup lang="ts">
import Sheet from '../../shared/ui/Sheet.vue';
import Btn from '../../shared/ui/Btn.vue';
import { t } from '../../shared/i18n/index.ts';

/** Picking a reason is the confirmation: one tap, no extra "are you sure" step. */
defineProps<{ open: boolean; title: string }>();
defineEmits<{ close: []; pick: [reason: string] }>();
const REASONS = ['void.wrong', 'void.changed', 'void.quality', 'void.other'] as const;
</script>

<template>
  <Sheet :open="open" :title="title" @close="$emit('close')">
    <p class="mb-3 text-ink-2">{{ t('order.reason') }}</p>
    <div class="grid gap-2">
      <Btn v-for="r in REASONS" :key="r" class="justify-start" @click="$emit('pick', t(r))">{{ t(r) }}</Btn>
    </div>
  </Sheet>
</template>
