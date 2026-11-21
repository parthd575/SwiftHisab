<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { Languages, Loader2 } from 'lucide-vue-next';
import Field from '../../shared/ui/Field.vue';
import { api, ApiError } from '../../shared/api/client.ts';
import { outletPath } from '../../shared/api/query.ts';
import { t } from '../../shared/i18n/index.ts';
import type { Names } from '../../shared/api/types.ts';

/**
 * Optional Gujarati / Hindi names. Search and the captain's menu use them automatically.
 * With `source` (the English name) they are suggested automatically as the name is typed; the person can edit
 * them, and a name they typed or saved earlier is never overwritten except by the explicit button.
 */
const props = defineProps<{ modelValue: Names; source?: string }>();
const emit = defineEmits<{ 'update:modelValue': [v: Names] }>();
const LANGS = ['gu', 'hi'] as const;
const available = ref(true), busy = ref(false), failed = ref(false);
const lastAuto: Partial<Record<'gu' | 'hi', string>> = {};   // what we filled in ourselves: still ours to refresh
let timer: ReturnType<typeof setTimeout> | undefined, seq = 0;

const set = (lang: 'gu' | 'hi', v: string) => {
  const next = { ...props.modelValue, [lang]: v.trim() };
  if (!next[lang]) delete next[lang];
  emit('update:modelValue', next);
};

async function translate(text: string, force: boolean) {
  const mine = ++seq; busy.value = true; failed.value = false;
  try {
    const { names } = await api<{ names: Names }>('POST', outletPath('/translate'), { body: { text } });
    if (mine !== seq) return;                       // the name changed again while we waited
    const next = { ...props.modelValue };
    for (const l of LANGS) {
      const cur = next[l] ?? '';
      if (names[l] && (force || !cur || cur === lastAuto[l])) { next[l] = names[l]; lastAuto[l] = names[l]; }
    }
    emit('update:modelValue', next);
  } catch (e) {
    if (e instanceof ApiError && e.code === 'translate_unavailable') available.value = false; else failed.value = true;
  } finally { if (mine === seq) busy.value = false; }
}

watch(() => props.source, (s) => {
  clearTimeout(timer);
  const text = s?.trim() ?? '';
  if (!available.value || text.length < 2) { seq++; busy.value = false; return; }
  timer = setTimeout(() => translate(text, false), 700);
});
onBeforeUnmount(() => { clearTimeout(timer); seq++; });
</script>

<template>
  <div class="space-y-2">
    <div class="grid grid-cols-2 gap-3">
      <Field label="ગુજરાતી" v-slot="{ id }"><input :id="id" class="field" :value="modelValue.gu ?? ''" lang="gu" @input="set('gu', ($event.target as HTMLInputElement).value)" /></Field>
      <Field label="हिन्दी" v-slot="{ id }"><input :id="id" class="field" :value="modelValue.hi ?? ''" lang="hi" @input="set('hi', ($event.target as HTMLInputElement).value)" /></Field>
    </div>
    <div v-if="source !== undefined && available" class="flex items-center justify-between gap-3 text-sm text-ink-2">
      <span role="status" aria-live="polite" class="flex min-w-0 items-center gap-2">
        <Loader2 v-if="busy" class="size-4 shrink-0 animate-spin" aria-hidden="true" />
        <template v-if="busy">{{ t('names.translating') }}</template>
        <template v-else-if="failed">{{ t('names.failed') }}</template>
        <template v-else>{{ t('names.hint') }}</template>
      </span>
      <button type="button" class="btn btn-ghost shrink-0 !min-h-9 !px-2" :disabled="busy || (source ?? '').trim().length < 2" @click="translate((source ?? '').trim(), true)">
        <Languages class="size-4" aria-hidden="true" />{{ t('names.auto') }}
      </button>
    </div>
  </div>
</template>
