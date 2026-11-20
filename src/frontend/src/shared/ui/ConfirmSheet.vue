<script setup lang="ts">
import Sheet from './Sheet.vue';
import Btn from './Btn.vue';
import { t } from '../i18n/index.ts';

/** "Are you sure?" for actions that are easy to hit by mistake. Cancel is the default focus, so Enter cannot confirm by accident. */
defineProps<{ open: boolean; title: string; message: string; confirmLabel: string; busy?: boolean }>();
defineEmits<{ close: []; confirm: [] }>();
</script>

<template>
  <Sheet :open="open" :title="title" @close="$emit('close')">
    <p class="mb-4 text-ink-2">{{ message }}</p>
    <div class="grid grid-cols-2 gap-2">
      <Btn lg autofocus @click="$emit('close')">{{ t('common.cancel') }}</Btn>
      <Btn variant="primary" lg :loading="busy" @click="$emit('confirm')">{{ confirmLabel }}</Btn>
    </div>
  </Sheet>
</template>
