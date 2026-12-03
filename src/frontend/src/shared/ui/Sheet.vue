<script setup lang="ts">
import { X } from 'lucide-vue-next';
import { t } from '../i18n/index.ts';
import { useDialog } from '../lib/dialog.ts';

/** Native <dialog>: focus trap, Esc to close and inert background come from the platform, not from us. */
const props = defineProps<{ open: boolean; title: string }>();
const emit = defineEmits<{ close: [] }>();
// A control inside the sheet marked `autofocus` (a quantity, an amount) gets the cursor; otherwise the sheet itself does, so Esc and Tab behave.
const el = useDialog(() => props.open, () => el.value?.querySelector<HTMLElement>('[autofocus]:not([tabindex="-1"])')?.focus());
</script>

<template>
  <dialog ref="el" :aria-label="title" class="sheet m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl border border-line bg-surface p-0 text-ink backdrop:bg-black/50 md:m-auto md:max-w-md md:rounded-3xl"
    @close="emit('close')" @click.self="emit('close')">
    <div v-if="open" tabindex="-1" autofocus class="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 outline-none">
      <header class="mb-3 flex items-center justify-between gap-2">
        <h2 class="text-lg font-semibold">{{ title }}</h2>
        <button class="btn btn-ghost !min-h-11 !min-w-11 !px-2.5" :aria-label="t('common.cancel')" @click="emit('close')"><X class="size-5" aria-hidden="true" /></button>
      </header>
      <slot />
    </div>
  </dialog>
</template>
