<script setup lang="ts">
import { ref, watch } from 'vue';
import { useShortcuts } from '../lib/shortcuts.ts';
import Sheet from './Sheet.vue';
import Btn from './Btn.vue';
import { t } from '../i18n/index.ts';

/** Sheet + form + Save. Destructive removal is two taps in place ("Tap again to confirm"), not a modal on a modal. */
const props = defineProps<{ open: boolean; title: string; busy?: boolean; removeLabel?: string; submitLabel?: string }>();
const emit = defineEmits<{ close: []; submit: []; remove: [] }>();
const confirming = ref(false);
watch(() => props.open, () => { confirming.value = false; });
const form = ref<HTMLFormElement>();
useShortcuts([{ keys: 'ctrl+enter', label: 'sc.save', group: 'sc.g.sheets', inDialog: true, when: () => props.open && !props.busy, run: () => form.value?.requestSubmit() }]);
function remove() { if (confirming.value) emit('remove'); else confirming.value = true; }
</script>

<template>
  <Sheet :open="open" :title="title" @close="emit('close')">
    <form ref="form" class="space-y-4" novalidate @submit.prevent="emit('submit')">
      <slot />
      <Btn type="submit" variant="primary" lg class="w-full" :loading="busy">{{ submitLabel ?? t('common.save') }}</Btn>
      <Btn v-if="removeLabel" :variant="confirming ? 'danger' : 'ghost'" class="w-full" :class="confirming ? '' : 'text-danger'" @click="remove">{{ confirming ? t('common.confirmRemove') : removeLabel }}</Btn>
    </form>
  </Sheet>
</template>
