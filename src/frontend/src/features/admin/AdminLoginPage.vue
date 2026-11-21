<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { TriangleAlert } from 'lucide-vue-next';
import BrandMark from '../../shared/ui/BrandMark.vue';
import Btn from '../../shared/ui/Btn.vue';
import Field from '../../shared/ui/Field.vue';
import { ApiError, api } from '../../shared/api/client.ts';
import { errorMessage } from '../../shared/api/action.ts';
import { setAdmin } from '../../shared/lib/session.ts';

const router = useRouter();
const email = ref(''), password = ref(''), busy = ref(false), error = ref('');
async function submit() {
  busy.value = true; error.value = '';
  try {
    const r = await api<{ accessToken: string; admin: { name: string } }>('POST', '/admin/login', { body: { email: email.value, password: password.value } });
    setAdmin(r.accessToken, r.admin.name);
    await router.replace('/admin');
  } catch (e) { error.value = e instanceof ApiError && e.status === 401 ? 'Wrong email or password.' : errorMessage(e); }
  finally { busy.value = false; }
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-8">
    <BrandMark size="lg" />
    <div><h1 class="text-3xl font-bold tracking-tight">Super admin sign in</h1><p class="mt-1 text-ink-2">For the SwiftHisab team. Businesses sign in on the main page.</p></div>
    <form class="space-y-4" @submit.prevent="submit">
      <Field label="Email" required v-slot="{ id }"><input :id="id" v-model="email" type="email" class="field" autocomplete="username" required /></Field>
      <Field label="Password" required v-slot="{ id }"><input :id="id" v-model="password" type="password" class="field" autocomplete="current-password" required /></Field>
      <Btn type="submit" variant="primary" lg class="w-full" :loading="busy">Sign in</Btn>
    </form>
    <p v-if="error" class="flex items-start gap-2 rounded-ctl bg-danger-soft p-3 text-danger" role="alert"><TriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true" />{{ error }}</p>
    <RouterLink to="/login" class="text-center text-ink-2 underline">Back to business sign in</RouterLink>
  </div>
</template>
