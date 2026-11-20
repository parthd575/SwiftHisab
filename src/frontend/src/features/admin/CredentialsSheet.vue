<script setup lang="ts">
import { ref, watch } from 'vue';
import { Check, Copy } from 'lucide-vue-next';
import Sheet from '../../shared/ui/Sheet.vue';
import Btn from '../../shared/ui/Btn.vue';
import type { Credentials } from './adminApi.ts';

/** Shown once after creating a client or resetting the owner's password: the only time the password is visible. */
const props = defineProps<{ creds: Credentials | null; title: string }>();
defineEmits<{ close: [] }>();
const copied = ref(false);
watch(() => props.creds, () => { copied.value = false; });
async function copy() {
  if (!props.creds) return;
  try { await navigator.clipboard.writeText(`Email: ${props.creds.email}\nPassword: ${props.creds.password}`); copied.value = true; } catch { /* the values are on screen to copy by hand */ }
}
</script>

<template>
  <Sheet :open="!!creds" :title="title" @close="$emit('close')">
    <div v-if="creds" class="space-y-4">
      <p class="text-ink-2">Give these to the owner. The password is shown only now; they sign in on the main page with "Owner login".</p>
      <dl class="space-y-2 rounded-card bg-sunk p-4">
        <div><dt class="text-sm text-ink-2">Email</dt><dd class="break-all font-medium">{{ creds.email }}</dd></div>
        <div><dt class="text-sm text-ink-2">Temporary password</dt><dd class="num select-all text-xl font-bold tracking-wide">{{ creds.password }}</dd></div>
      </dl>
      <Btn variant="primary" lg class="w-full" @click="copy"><component :is="copied ? Check : Copy" class="size-5" aria-hidden="true" />{{ copied ? 'Copied' : 'Copy both' }}</Btn>
    </div>
  </Sheet>
</template>
