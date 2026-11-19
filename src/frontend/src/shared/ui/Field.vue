<script setup lang="ts">
import { useId } from 'vue';

/** Label + control + hint/error, wired for screen readers. Usage: <Field label="Name" v-slot="{ id }"><input :id="id" class="field" /></Field> */
defineProps<{ label: string; hint?: string; error?: string }>();
const id = useId();
</script>

<template>
  <div>
    <label class="label" :for="id">{{ label }}</label>
    <slot :id="id" />
    <p v-if="error" class="mt-1 text-sm text-danger" role="alert">{{ error }}</p>
    <p v-else-if="hint" class="mt-1 text-sm text-ink-2">{{ hint }}</p>
  </div>
</template>
