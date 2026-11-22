<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Hash, KeyRound, Loader2, TriangleAlert } from 'lucide-vue-next';
import PinPad from '../../shared/ui/PinPad.vue';
import BrandMark from '../../shared/ui/BrandMark.vue';
import Btn from '../../shared/ui/Btn.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import { lang, setLang, t, type Lang } from '../../shared/i18n/index.ts';
import { errorMessage } from '../../shared/api/action.ts';
import { device, sessionExpired } from '../../shared/lib/session.ts';
import { homePath, TYPE_META } from '../../shared/lib/profile.ts';
import { config } from '../../shared/config.ts';
import illustrationLight from '../../assets/login-illustration.svg';
import { ownerLogin, pinLogin } from './api.ts';

const router = useRouter();
const route = useRoute();
const owner = ref(true);                    // owner sign-in is the default; staff PIN login sits behind config.staffLogin
const busy = ref(false);
const error = ref('');
const errCount = ref(0);
const email = ref('');
const password = ref('');
const bad = reactive<{ slug?: string; code?: string }>({});   // inline, next to the field that needs fixing
const slugEl = ref<HTMLInputElement>();
const codeEl = ref<HTMLInputElement>();
const LANGS: { value: Lang; label: string }[] = [{ value: 'en', label: 'EN' }, { value: 'gu', label: 'ગુ' }, { value: 'hi', label: 'हि' }];
const FEATURES = Object.values(TYPE_META);

async function run(fn: () => Promise<void>) {
  busy.value = true; error.value = '';
  try { await fn(); sessionExpired.value = false; await router.replace((route.query.next as string) || homePath()); }
  catch (e) { error.value = errorMessage(e); errCount.value++; }
  finally { busy.value = false; }
}
function submitPin(pin: string) {
  bad.slug = device.tenantSlug.trim() ? undefined : t('login.needOutlet');
  bad.code = device.staffCode.trim() ? undefined : t('login.needStaff');
  if (bad.slug || bad.code) { (bad.slug ? slugEl : codeEl).value?.focus(); errCount.value++; return; } // errCount clears the PIN, the entered codes stay
  return run(() => pinLogin(device.tenantSlug.trim().toLowerCase(), device.staffCode.trim(), pin));
}
function toggleMode() { owner.value = !owner.value; error.value = ''; }
</script>

<template>
  <div class="min-h-dvh lg:grid lg:grid-cols-[1.18fr_1fr]">
    <section class="relative hidden flex-col justify-between overflow-hidden bg-[var(--panel)] p-12 text-[var(--on-panel)] lg:flex" aria-hidden="true"
      style="background-image: radial-gradient(48rem 34rem at 15% 8%, color-mix(in srgb, var(--accent-on-panel) 16%, transparent), transparent 65%)">
      <BrandMark size="lg" invert />
      <div class="max-w-lg space-y-8">
        <h2 class="text-5xl font-bold leading-[1.1] tracking-tight">{{ t('login.headline') }}</h2>
        <ul class="space-y-4">
          <li v-for="f in FEATURES" :key="f.blurb" class="flex items-center gap-4 text-lg opacity-85">
            <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10"><component :is="f.icon" class="size-5 text-[var(--accent-on-panel)]" /></span>{{ t(f.blurb) }}
          </li>
        </ul>
      </div>
      <!-- Original colours straight on the panel, no backdrop. A hairline light edge keeps the dark hair and laptop readable.
           It plays because it is loaded as an image (SMIL runs inside <img>). -->
      <img :src="illustrationLight" alt="" class="pointer-events-none mx-auto mt-2 h-[38vh] min-h-48 w-full max-w-2xl object-contain" style="filter: drop-shadow(0 0 1.5px rgba(243, 238, 230, .9)) drop-shadow(0 0 14px rgba(144, 0, 230, .25))" />
      <p class="text-sm opacity-60">{{ t('login.built') }}</p>
    </section>

    <main class="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-8 lg:my-auto lg:min-h-0 lg:max-w-md lg:py-0">
      <BrandMark class="lg:hidden" />
      <img :src="illustrationLight" alt="" class="pointer-events-none -mb-2 h-40 w-full object-contain lg:hidden" style="filter: drop-shadow(0 0 1.5px rgba(243, 238, 230, .9))" />
      <div class="flex items-start justify-between gap-3">
        <div>
          <h1 class="text-3xl font-bold tracking-tight">{{ owner ? t('login.owner') : t('login.title') }}</h1>
          <p class="mt-1 text-ink-2">{{ owner ? t('login.ownerSub') : t('login.sub') }}</p>
        </div>
        <div class="w-40 shrink-0"><Segmented :model-value="lang" :options="LANGS" label="Language" @update:model-value="setLang" /></div>
      </div>

      <p v-if="sessionExpired" class="flex items-center gap-2 rounded-ctl bg-info-soft p-3 text-info" role="status"><TriangleAlert class="size-5 shrink-0" aria-hidden="true" />{{ t('login.sessionExpired') }}</p>

      <form v-if="!owner && config.staffLogin" class="space-y-5" novalidate @submit.prevent>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label" for="slug">{{ t('login.outlet') }}<span class="text-danger" aria-hidden="true"> *</span></label>
            <input id="slug" ref="slugEl" v-model="device.tenantSlug" class="field" :class="bad.slug ? '!border-danger' : ''" autocapitalize="none" autocomplete="off" :aria-invalid="!!bad.slug" aria-describedby="slug-err" @focus="($event.target as HTMLInputElement).select()" @input="bad.slug = undefined" />
            <p id="slug-err" class="mt-1 min-h-5 text-sm text-danger" role="alert">{{ bad.slug }}</p>
          </div>
          <div>
            <label class="label" for="code">{{ t('login.staff') }}<span class="text-danger" aria-hidden="true"> *</span></label>
            <input id="code" ref="codeEl" v-model="device.staffCode" class="field" :class="bad.code ? '!border-danger' : ''" autocapitalize="characters" autocomplete="off" :aria-invalid="!!bad.code" aria-describedby="code-err" @focus="($event.target as HTMLInputElement).select()" @input="bad.code = undefined" />
            <p id="code-err" class="mt-1 min-h-5 text-sm text-danger" role="alert">{{ bad.code }}</p>
          </div>
        </div>
        <p class="-mt-2 text-center text-ink-2">{{ t('login.pin') }}</p>
        <PinPad :busy="busy" :error="errCount" @complete="submitPin" />
        <p v-if="busy" class="flex items-center justify-center gap-2 text-ink-2" role="status"><Loader2 class="size-5 animate-spin" aria-hidden="true" />{{ t('login.signingIn') }}</p>
      </form>

      <form v-else class="space-y-4" @submit.prevent="run(() => ownerLogin(email, password))">
        <div><label class="label" for="email">{{ t('login.email') }}<span class="text-danger" aria-hidden="true"> *</span></label><input id="email" v-model="email" type="email" class="field" autocomplete="username" required /></div>
        <div><label class="label" for="pw">{{ t('login.password') }}<span class="text-danger" aria-hidden="true"> *</span></label><input id="pw" v-model="password" type="password" class="field" autocomplete="current-password" required /></div>
        <Btn type="submit" variant="primary" lg class="w-full" :loading="busy">{{ t('login.submit') }}</Btn>
      </form>

      <p v-if="error" class="flex items-start gap-2 rounded-ctl bg-danger-soft p-3 text-danger" role="alert"><TriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true" />{{ error }}</p>
      <Btn v-if="config.staffLogin" class="w-full" :disabled="busy" @click="toggleMode"><component :is="owner ? Hash : KeyRound" class="size-5" aria-hidden="true" />{{ owner ? t('login.staffMode') : t('login.owner') }}</Btn>
      <RouterLink to="/admin/login" class="text-center text-sm text-ink-2 underline">SwiftHisab team</RouterLink>
    </main>
  </div>
</template>
