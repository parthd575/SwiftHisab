<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Loader2 } from 'lucide-vue-next';
import { get } from '../../shared/api/client.ts';
import { setMe, startImpersonation } from '../../shared/lib/session.ts';
import type { Me } from '../../shared/api/types.ts';

/** Landing page of "Open as admin": takes the borrowed token from the URL fragment, signs this tab in with it, and goes to the app. */
const error = ref('');
onMounted(async () => {
  const token = window.location.hash.slice(1);
  history.replaceState(null, '', '/impersonate');   // the token is gone from the address bar and history at once
  if (!token) { error.value = 'This link has no sign-in. Open the client again from the admin screens.'; return; }
  try {
    startImpersonation(token);
    setMe(await get<Me>('/me'));
    window.location.replace('/');
  } catch { error.value = 'The sign-in link has expired or is not valid. Open the client again from the admin screens.'; }
});
</script>

<template>
  <main class="grid min-h-dvh place-items-center p-6 text-center">
    <p v-if="error" class="max-w-sm text-danger" role="alert">{{ error }}</p>
    <p v-else class="flex items-center gap-2 text-ink-2" role="status"><Loader2 class="size-5 animate-spin" aria-hidden="true" />Opening…</p>
  </main>
</template>
