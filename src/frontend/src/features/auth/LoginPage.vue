<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Hash, KeyRound, Loader2, TriangleAlert } from 'lucide-vue-next';
import PinPad from '../../shared/ui/PinPad.vue';
import BrandMark from '../../shared/ui/BrandMark.vue';
import Btn from '../../shared/ui/Btn.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import { lang, setLang, t, type Key, type Lang } from '../../shared/i18n/index.ts';
import { errorMessage } from '../../shared/api/action.ts';
import { device, sessionExpired } from '../../shared/lib/session.ts';
import { homePath, TYPE_META } from '../../shared/lib/profile.ts';
import { config } from '../../shared/config.ts';
import PaperPrinter from '../../shared/ui/PaperPrinter.vue';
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
const FEATURES = (['restaurant', 'kirana', 'garage'] as const).map((k) => TYPE_META[k]);

// The printer beside the form prints a bill for each kind of business in turn.
const SLIPS: [string, number][][] = [[['r1', 60], ['r2', 260], ['r3', 150]], [['k1', 160], ['k2', 75], ['k3', 62]], [['g1', 1450], ['g2', 320], ['g3', 600]]];
const shown = ref(0);
const slip = computed(() => SLIPS[shown.value]!);
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
let turn: ReturnType<typeof setInterval> | undefined;
onMounted(() => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches && matchMedia('(min-width: 64rem)').matches) turn = setInterval(() => { if (!document.hidden) shown.value = (shown.value + 1) % SLIPS.length; }, 5500); });
onBeforeUnmount(() => clearInterval(turn));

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
  <div data-full class="min-h-dvh lg:grid lg:grid-cols-[1.1fr_1fr]">
    <section class="night ruled hidden flex-col overflow-hidden p-12 lg:flex" aria-hidden="true">
      <BrandMark size="lg" />
      <h2 class="mt-[7vh] max-w-xl text-5xl font-semibold leading-[1.02] tracking-tight xl:text-6xl">{{ t('login.headline') }}</h2>
      <div class="mt-auto grid items-end gap-10 pt-10 xl:grid-cols-[1fr_19rem]">
        <ul class="space-y-2 max-xl:hidden">
          <li v-for="(f, i) in FEATURES" :key="f.blurb" class="flex items-center gap-4 rounded-card p-3 transition duration-300" :class="i === shown ? 'bg-sunk' : 'text-ink-2'">
            <span class="grid size-11 shrink-0 place-items-center rounded-xl transition duration-300" :class="i === shown ? 'btn-primary' : 'bg-sunk'"><component :is="f.icon" class="size-5" /></span>{{ t(f.blurb) }}
          </li>
        </ul>
        <PaperPrinter :job="shown" decorative class="w-full max-w-76 [--feed:1.1s] max-xl:mx-auto">
          <ul class="space-y-1.5">
            <li v-for="[k, p] in slip" :key="k" class="num flex justify-between gap-3"><span>{{ t(`login.s.${k}` as Key) }}</span><span class="font-semibold">{{ rupees(p) }}</span></li>
          </ul>
          <p class="num mt-3 flex items-baseline justify-between border-t-2 border-dashed border-[#C2CFC6] pt-3 font-display text-3xl font-bold"><span class="text-lg">{{ t('login.s.total') }}</span>{{ rupees(slip.reduce((a, x) => a + x[1], 0)) }}</p>
          <p class="mt-1 text-sm text-[#465A51]">{{ t('login.s.paid') }}. {{ t('login.s.done') }}</p>
        </PaperPrinter>
      </div>
      <p class="mt-8 text-sm text-ink-2">{{ t('login.built') }}</p>
    </section>

    <main class="dawn flex min-h-dvh flex-col lg:justify-center">
      <header class="night ruled px-5 pb-16 pt-[max(1.75rem,env(safe-area-inset-top))] lg:hidden">
        <BrandMark />
        <p class="mt-6 max-w-sm font-display text-3xl font-semibold leading-[1.05] tracking-tight">{{ t('login.headline') }}</p>
      </header>
      <div class="mx-auto flex w-full max-w-md flex-col gap-5 px-4 pb-8 max-lg:-mt-10">
      <div class="card relative flex flex-col gap-5 !rounded-3xl p-5 sm:p-8">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h1 class="text-3xl font-semibold leading-tight tracking-tight">{{ owner ? t('login.owner') : t('login.title') }}</h1>
          <p class="mt-1 text-ink-2">{{ owner ? t('login.ownerSub') : t('login.sub') }}</p>
        </div>
        <div class="w-36 shrink-0"><Segmented :model-value="lang" :options="LANGS" label="Language" @update:model-value="setLang" /></div>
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
      </div>
      <RouterLink to="/admin/login" class="text-center text-sm text-ink-2 underline">SwiftHisab team</RouterLink>
      </div>
    </main>
  </div>
</template>
