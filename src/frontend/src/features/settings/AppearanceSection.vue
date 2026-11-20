<script setup lang="ts">
import { Check } from 'lucide-vue-next';
import FormCard from '../../shared/ui/FormCard.vue';
import Field from '../../shared/ui/Field.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import RadioCard from '../../shared/ui/RadioCard.vue';
import Switch from '../../shared/ui/Switch.vue';
import Btn from '../../shared/ui/Btn.vue';
import { helpOpen, setShortcutsOn, shortcutsOn } from '../../shared/lib/shortcuts.ts';
import { ACCENTS, usePrefs, type Mode, type TextSize } from '../../shared/lib/prefs.ts';
import { lang, setLang, t, type Lang } from '../../shared/i18n/index.ts';

// Everything here is per-device and applies instantly: no Save button.
const p = usePrefs();
const MODES: { value: Mode; label: string }[] = [{ value: 'light', label: t('set.light') }, { value: 'dark', label: t('set.dark') }, { value: 'system', label: t('set.system') }];
const SIZES: { value: TextSize; label: string }[] = [{ value: 'sm', label: t('set.small') }, { value: 'md', label: t('set.medium') }, { value: 'lg', label: t('set.large') }];
const PREVIEW: Record<Mode, string> = { light: '#F7F4EE', dark: '#16130F', system: 'linear-gradient(135deg, #F7F4EE 50%, #16130F 50%)' };
const LANGS: { value: Lang; label: string }[] = [{ value: 'en', label: 'English' }, { value: 'gu', label: 'ગુજરાતી' }, { value: 'hi', label: 'हिन्दी' }];
</script>

<template>
  <FormCard :title="t('set.appearance')" :hint="t('set.appearanceHint')" no-save>
    <div>
      <p class="label">{{ t('set.mode') }}</p>
      <div class="grid grid-cols-3 gap-2" role="radiogroup" :aria-label="t('set.mode')">
        <RadioCard v-for="m in MODES" :key="m.value" :selected="p.mode.value === m.value" class="!items-stretch !gap-2" @click="p.setMode(m.value)">
          <span class="h-14 w-full rounded-lg border border-line" :style="{ background: PREVIEW[m.value] }" aria-hidden="true">
            <span class="m-2 block h-2 w-8 rounded-full bg-accent" /><span class="m-2 mt-1 block h-2 w-12 rounded-full" :style="{ background: m.value === 'dark' ? '#3A332A' : '#DDD5C8' }" />
          </span><span class="text-center">{{ m.label }}</span>
        </RadioCard>
      </div>
      <p class="mt-1 text-sm text-ink-2">{{ t('set.systemHint') }}</p>
    </div>
    <div>
      <p class="label">{{ t('set.accent') }}</p>
      <div class="grid grid-cols-5 gap-2" role="radiogroup" :aria-label="t('set.accent')">
        <RadioCard v-for="a in ACCENTS" :key="a.id" :selected="p.accent.value === a.id" class="min-h-20" @click="p.setAccent(a.id)">
          <span class="grid size-8 place-items-center rounded-full text-white" :style="{ background: a.swatch }"><Check v-if="p.accent.value === a.id" class="size-4" aria-hidden="true" /></span>{{ a.label }}
        </RadioCard>
      </div>
    </div>
    <Field :label="t('set.textSize')"><Segmented :model-value="p.size.value" :options="SIZES" :label="t('set.textSize')" @update:model-value="p.setSize" /></Field>
    <Field :label="t('set.language')"><Segmented :model-value="lang" :options="LANGS" :label="t('set.language')" @update:model-value="setLang" /></Field>
    <div>
      <Switch :model-value="shortcutsOn" @update:model-value="setShortcutsOn"><span class="block font-medium">{{ t('sc.setting') }}</span><span class="block text-sm font-normal text-ink-2">{{ t('sc.settingHint') }}</span></Switch>
      <Btn class="mt-2" @click="helpOpen = true">{{ t('sc.view') }}</Btn>
    </div>
  </FormCard>
</template>
