<script setup lang="ts">
import { useRouter } from 'vue-router';
import { LogOut } from 'lucide-vue-next';
import BrandMark from '../../shared/ui/BrandMark.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import { adminSession, clearAdmin } from '../../shared/lib/session.ts';
import { queryClient } from '../../shared/api/query.ts';

/** Frame for the super-admin screens (SwiftHisab staff only; English, desktop-first). */
const router = useRouter();
function signOut() { clearAdmin(); queryClient.clear(); router.replace('/admin/login'); }
</script>

<template>
  <header class="sticky top-0 z-10 border-b border-line bg-surface">
    <div class="mx-auto flex max-w-[90rem] items-center gap-3 px-4 py-3 lg:px-8">
      <RouterLink to="/admin" class="rounded-ctl" aria-label="SwiftHisab admin home"><BrandMark /></RouterLink>
      <Chip tone="accent">Super admin</Chip>
      <span class="ml-auto hidden text-sm text-ink-2 sm:inline">{{ adminSession.name }}</span>
      <Btn variant="ghost" @click="signOut"><LogOut class="size-5" aria-hidden="true" />Sign out</Btn>
    </div>
  </header>
  <main class="page space-y-5"><slot /></main>
</template>
