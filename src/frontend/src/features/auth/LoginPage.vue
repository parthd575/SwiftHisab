<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import PinPad from '../../shared/ui/PinPad.vue';
import BrandMark from '../../shared/ui/BrandMark.vue';
import Btn from '../../shared/ui/Btn.vue';
import { lang, setLang, t, type Lang } from '../../shared/i18n/index.ts';
import { errorMessage } from '../../shared/api/action.ts';
import { device } from '../../shared/lib/session.ts';
import { ownerLogin, pinLogin } from './api.ts';

const router = useRouter();
const route = useRoute();
const owner = ref(false);
const busy = ref(false);
const error = ref('');
const errCount = ref(0);
const email = ref('');
const password = ref('');
const LANGS: [Lang, string][] = [['en', 'EN'], ['gu', 'ગુ'], ['hi', 'हि']];

async function run(fn: () => Promise<void>) {
  busy.value = true; error.value = '';
  try { await fn(); await router.replace((route.query.next as string) || '/floor'); }
  catch (e) { error.value = errorMessage(e); errCount.value++; }
  finally { busy.value = false; }
}
function submitPin(pin: string) {
  if (!device.tenantSlug.trim() || !device.staffCode.trim()) { error.value = t('login.missing'); errCount.value++; return; }
  return run(() => pinLogin(device.tenantSlug.trim().toLowerCase(), device.staffCode.trim(), pin));
}
</script>

<template>
  <div class="min-h-dvh lg:grid lg:grid-cols-[1.15fr_1fr]">
    <section class="hidden flex-col justify-between bg-[var(--panel)] p-12 text-[var(--on-panel)] lg:flex" aria-hidden="true">
      <BrandMark size="lg" invert />
      <div class="max-w-md space-y-6">
        <h2 class="text-4xl font-bold leading-tight tracking-tight">Every bill, void and discount, on the record.</h2>
        <ul class="space-y-3 text-lg opacity-80"><li>Jain-safe kitchen tickets, impossible to miss</li><li>GST-ready bills with gap-free numbering</li><li>Gujarati · हिन्दी · English, for every screen</li></ul>
      </div>
      <p class="text-sm opacity-60">Built for cafes and restaurants in Gujarat.</p>
    </section>
  <main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-8 lg:min-h-0 lg:py-0 lg:my-auto">
    <BrandMark class="lg:hidden" />
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-bold">{{ t('login.title') }}</h1>
      <div class="flex gap-1" role="group" aria-label="Language">
        <button v-for="[code, label] in LANGS" :key="code" class="btn !min-h-11 !px-3" :class="lang === code ? 'btn-primary' : 'btn-ghost'" @click="setLang(code)">{{ label }}</button>
      </div>
    </div>

    <form v-if="!owner" class="space-y-5" @submit.prevent>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="label" for="slug">{{ t('login.outlet') }}</label><input id="slug" v-model="device.tenantSlug" class="field" autocapitalize="none" autocomplete="off" /></div>
        <div><label class="label" for="code">{{ t('login.staff') }}</label><input id="code" v-model="device.staffCode" class="field" autocapitalize="characters" autocomplete="off" /></div>
      </div>
      <p class="text-center text-ink-2">{{ t('login.pin') }}</p>
      <PinPad :busy="busy" :error="errCount" @complete="submitPin" />
    </form>

    <form v-else class="space-y-4" @submit.prevent="run(() => ownerLogin(email, password))">
      <div><label class="label" for="email">{{ t('login.email') }}</label><input id="email" v-model="email" type="email" class="field" autocomplete="username" required /></div>
      <div><label class="label" for="pw">{{ t('login.password') }}</label><input id="pw" v-model="password" type="password" class="field" autocomplete="current-password" required /></div>
      <Btn type="submit" variant="primary" lg class="w-full" :loading="busy">{{ t('login.submit') }}</Btn>
    </form>

    <p v-if="error" class="rounded-ctl bg-danger-soft p-3 text-center text-danger" role="alert">{{ error }}</p>
    <Btn variant="ghost" @click="owner = !owner; error = ''">{{ owner ? t('login.staffMode') : t('login.owner') }}</Btn>
  </main>
  </div>
</template>
