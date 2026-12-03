<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next';

withDefaults(defineProps<{ variant?: 'primary' | 'pay' | 'selected' | 'secondary' | 'ghost' | 'danger'; lg?: boolean; loading?: boolean; type?: 'button' | 'submit' }>(), { variant: 'secondary', type: 'button' });
</script>

<template>
  <button :type="type" class="btn" :class="[`btn-${variant}`, { 'btn-lg': lg }]" :disabled="loading" :aria-busy="loading || undefined">
    <Loader2 v-if="loading" class="size-5 animate-spin" aria-hidden="true" />
    <slot />
  </button>
</template>
