<script setup lang="ts">
import { ShieldAlert } from 'lucide-vue-next';
import { endImpersonation, isImpersonating, session } from '../shared/lib/session.ts';

/** Shown on every screen of a super admin's borrowed session, so nobody forgets whose business this is and that changes are real. */
</script>

<template>
  <div v-if="isImpersonating()" class="flex flex-wrap items-center justify-between gap-2 bg-danger px-4 py-2 text-sm font-medium text-white" role="status">
    <span class="flex items-center gap-2"><ShieldAlert class="size-5 shrink-0" aria-hidden="true" />Super admin: you are acting as the admin of {{ session.me?.outlets[0]?.name ?? 'this business' }}. Changes are real and logged.</span>
    <button type="button" class="rounded-ctl bg-white/20 px-3 py-1 font-semibold hover:bg-white/30" @click="endImpersonation">Exit</button>
  </div>
</template>
