<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { formatMoney } from '@pos/shared';
import Btn from '../../shared/ui/Btn.vue';
import Money from '../../shared/ui/Money.vue';
import { METHOD_ICON, METHODS } from '../billing/collect.ts';
import { t } from '../../shared/i18n/index.ts';
import type { Till } from './till.ts';

/** How the customer pays, on the bill itself: choose, optionally type what they handed over, press the one green key. */
const props = defineProps<{ till: Till; label: string; disabled?: boolean }>();
// The next notes a customer is likely to hand over.
const notes = computed(() => [...new Set([100, 500, 2000].map((s) => Math.ceil(props.till.due / (s * 100)) * s * 100))].filter((v) => v > props.till.due).slice(0, 2));
</script>

<template>
  <div class="space-y-2">
    <div class="grid auto-cols-fr grid-flow-col gap-1.5" role="radiogroup" :aria-label="t('pay.method')">
      <button v-for="[m, k] in METHODS" :key="m" type="button" role="radio" :aria-checked="till.method === m" :disabled="disabled || till.busy" class="btn !min-h-14 min-w-0 flex-col !gap-0.5 !px-0.5 text-sm short:!min-h-11" :class="till.method === m ? 'btn-selected' : 'btn-secondary'" @click="till.pick(m)"><component :is="METHOD_ICON[m]" class="size-5 short:hidden" aria-hidden="true" />{{ t(k) }}</button>
    </div>
    <div v-if="!till.qr" class="flex gap-1.5">
      <label class="relative min-w-0 flex-1">
        <span class="pointer-events-none absolute inset-y-0 left-3 flex max-w-[55%] items-center text-sm leading-tight text-ink-2">{{ till.method === 'cash' ? t('pay.received') : t('pay.amount') }}</span>
        <input v-model="till.entered" class="field num !pl-[45%] text-right text-xl font-bold placeholder:font-normal" inputmode="decimal" autocomplete="off" :disabled="disabled" :placeholder="String(till.due / 100)" @keydown.enter.exact.prevent="till.take()" />
      </label>
      <template v-if="till.method === 'cash'"><Btn v-for="n in notes" :key="n" class="num shrink-0 !px-3" :disabled="disabled" @click="till.entered = String(n / 100)">{{ formatMoney(n) }}</Btn></template>
    </div>
    <RouterLink v-if="till.addUpi" to="/settings/business#upi" class="block text-center text-sm text-accent-strong underline">{{ t('set.upiAdd') }}</RouterLink>
    <Btn variant="pay" lg class="!min-h-16 w-full" :disabled="disabled || !!till.qr" :loading="till.busy" @click="till.take()">
      <span class="flex min-w-0 flex-col items-center leading-tight">
        <span class="flex flex-wrap items-baseline justify-center gap-x-2 text-xl"><span class="whitespace-nowrap">{{ label }}</span><Money :paise="Math.min(till.received, till.due)" class="whitespace-nowrap" /></span>
        <span v-if="till.change" class="text-base" role="status">{{ t('pay.change') }} <Money :paise="till.change" class="text-xl" /></span>
      </span>
    </Btn>
  </div>
</template>
