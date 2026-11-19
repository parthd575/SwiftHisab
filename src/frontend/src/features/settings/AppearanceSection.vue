<script setup lang="ts">
import { Check } from 'lucide-vue-next';
import FormCard from '../../shared/ui/FormCard.vue';
import Field from '../../shared/ui/Field.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import { ACCENTS, usePrefs, type Mode, type TextSize } from '../../shared/lib/prefs.ts';
import { lang, setLang, t, type Lang } from '../../shared/i18n/index.ts';

// Everything here is per-device and applies instantly: no Save button.
const p = usePrefs();
const MODES: { value: Mode; label: string }[] = [{ value: 'light', label: t('set.light') }, { value: 'dark', label: t('set.dark') }, { value: 'system', label: t('set.system') }];
const SIZES: { value: TextSize; label: string }[] = [{ value: 'sm', label: t('set.small') }, { value: 'md', label: t('set.medium') }, { value: 'lg', label: t('set.large') }];
const LANGS: { value: Lang; label: string }[] = [{ value: 'en', label: 'English' }, { value: 'gu', label: 'ગુજરાતી' }, { value: 'hi', label: 'हिन्दी' }];
</script>

<template>
  <FormCard :title="t('set.appearance')" :hint="t('set.appearanceHint')" no-save>
    <Field :label="t('set.mode')"><Segmented :model-value="p.mode.value" :options="MODES" :label="t('set.mode')" @update:model-value="p.setMode" /></Field>
    <div>
      <p class="label">{{ t('set.accent') }}</p>
      <div class="grid grid-cols-5 gap-2" role="radiogroup" :aria-label="t('set.accent')">
        <button v-for="a in ACCENTS" :key="a.id" type="button" role="radio" :aria-checked="p.accent.value === a.id" class="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-ctl border-2 p-2 text-sm font-medium transition"
          :class="p.accent.value === a.id ? 'border-accent bg-accent-soft text-accent-strong' : 'border-line hover:bg-sunk'" @click="p.setAccent(a.id)">
          <span class="grid size-8 place-items-center rounded-full text-white" :style="{ background: a.swatch }"><Check v-if="p.accent.value === a.id" class="size-4" aria-hidden="true" /></span>{{ a.label }}
        </button>
      </div>
    </div>
    <Field :label="t('set.textSize')"><Segmented :model-value="p.size.value" :options="SIZES" :label="t('set.textSize')" @update:model-value="p.setSize" /></Field>
    <Field :label="t('set.language')"><Segmented :model-value="lang" :options="LANGS" :label="t('set.language')" @update:model-value="setLang" /></Field>
  </FormCard>
</template>
