<script setup lang="ts">
import { Phone } from 'lucide-vue-next';
import { SUPPORT_PHONES } from '../brand.ts';

/** SwiftHisab support numbers as tap-to-call links (the phone dials; on a desktop it opens the default calling app). */
defineProps<{ small?: boolean }>();
const show = (n: string) => `${n.slice(0, 5)} ${n.slice(5)}`;
</script>

<template>
  <span class="flex flex-wrap gap-2">
    <a v-for="n in SUPPORT_PHONES" :key="n" :href="`tel:+91${n}`" class="btn btn-secondary num" :class="small ? '!min-h-9 !px-3 text-sm' : '!min-h-11'"><Phone class="size-4" aria-hidden="true" />{{ show(n) }}</a>
  </span>
</template>
