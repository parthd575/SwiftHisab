<script setup lang="ts">
import { dismiss, toasts } from '../lib/toast.ts';
import { t } from '../i18n/index.ts';

const TONE = { ok: 'bg-ink text-canvas', error: 'bg-danger text-white', info: 'bg-ink text-canvas' } as const;
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
    <div v-for="x in toasts" :key="x.id" class="pop pointer-events-auto flex max-w-md items-center gap-3 rounded-ctl px-4 py-3 shadow-lg" :class="TONE[x.tone]">
      <span>{{ x.message }}</span>
      <button v-if="x.action" class="font-semibold underline underline-offset-2" @click="x.action.run(); dismiss(x.id)">{{ x.action.label || t('common.undo') }}</button>
    </div>
  </div>
</template>
