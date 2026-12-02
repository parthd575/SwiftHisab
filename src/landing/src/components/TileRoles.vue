<script setup lang="ts">
import { ref } from 'vue';
import { Check, Minus } from 'lucide-vue-next';

// Mirrors the minimum role on each screen in the app's router.
const roles = ['Captain', 'Cashier', 'Manager', 'Admin'];
const screens: [string, number][] = [['Tables and orders', 0], ['Counter billing', 1], ['Bill history', 1], ['Dashboard and reports', 2], ['Menu, staff and stock', 2]];
const role = ref(0);
</script>

<template>
  <h3>Everyone sees only their job</h3>
  <p class="mt-2">Staff sign in with a code and PIN. Pick a role.</p>
  <div class="seg mt-5 !grid grid-cols-2 !bg-white/60 sm:grid-cols-4 md:grid-cols-2 xl:!inline-flex xl:self-start" role="group" aria-label="Role">
    <button v-for="(r, i) in roles" :key="r" type="button" class="press !px-3" :aria-pressed="role === i" @click="role = i"><span v-if="role === i" class="seg-pill" /><span class="seg-label">{{ r }}</span></button>
  </div>
  <ul class="mt-4" aria-live="polite">
    <li v-for="[name, min] in screens" :key="name" class="flex items-center gap-3 border-b border-ink/15 py-2.5 transition-colors duration-200" :class="role >= min ? 'font-semibold' : 'text-[#3D5A50]'">
      <component :is="role >= min ? Check : Minus" :size="17" aria-hidden="true" />{{ name }}<span class="sr-only">{{ role >= min ? ': available' : ': hidden' }}</span>
    </li>
  </ul>
</template>
