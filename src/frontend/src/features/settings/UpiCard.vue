<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { QrCode as QrIcon } from 'lucide-vue-next';
import { UPI_PAYEE } from '@pos/shared';
import Btn from '../../shared/ui/Btn.vue';
import Field from '../../shared/ui/Field.vue';
import FormCard from '../../shared/ui/FormCard.vue';
import { useOutletPatch } from './useOutletPatch.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { t } from '../../shared/i18n/index.ts';
const QrCode = defineAsyncComponent(() => import('../../shared/ui/QrCode.vue')); // QR lib loads only when a QR is shown

/** Where UPI money goes. The code beside it is real: scanning it with any UPI app shows the name it would pay. */
const { outlet } = useOutletRecord();
const save = useOutletPatch();
const vpa = ref(''), touched = ref(false);
watch(() => outlet.value?.upiVpa, (v) => { vpa.value = v ?? ''; }, { immediate: true });
const typed = computed(() => vpa.value.trim());
const valid = computed(() => /^[A-Za-z0-9._-]{2,}@[A-Za-z0-9]{2,}$/.test(typed.value));
const code = computed(() => `upi://pay?pa=${typed.value}&pn=${encodeURIComponent(UPI_PAYEE)}&cu=INR`);
// The till links straight here when UPI is chosen and there is no ID yet.
const route = useRoute();
onMounted(() => { if (route.hash === '#upi') { const el = document.querySelector<HTMLInputElement>('#upi input'); el?.scrollIntoView({ block: 'center' }); el?.focus({ preventScroll: true }); } });
function submit() {
  touched.value = true;
  if (valid.value && typed.value !== outlet.value?.upiVpa) save.mutate({ upiVpa: typed.value });
}
</script>

<template>
  <FormCard id="upi" :title="t('set.upi')" :hint="t('set.upiHint')" no-save @submit="submit">
    <div class="grid items-start gap-5 sm:grid-cols-[1fr_11rem]">
      <div class="space-y-4">
        <Field :label="t('set.upiId')" :hint="t('set.upiWhere')" :error="touched && typed && !valid ? t('set.upiBad') : undefined" v-slot="{ id }"><input :id="id" v-model="vpa" class="field text-lg" placeholder="shopname@okaxis" inputmode="email" autocapitalize="none" autocomplete="off" spellcheck="false" @blur="touched = true" /></Field>
        <div class="flex gap-2">
          <Btn type="submit" variant="primary" :loading="save.isPending.value" :disabled="!valid || typed === outlet?.upiVpa">{{ t('common.save') }}</Btn>
          <Btn v-if="outlet?.upiVpa" variant="ghost" :disabled="save.isPending.value" @click="save.mutate({ upiVpa: null })">{{ t('common.remove') }}</Btn>
        </div>
      </div>
      <div class="rounded-card bg-sunk p-3 text-center text-sm text-ink-2 max-sm:mx-auto max-sm:w-44">
        <template v-if="valid"><QrCode :value="code" :label="t('set.upiTest')" /><p class="mt-2">{{ t('set.upiTest') }}</p></template>
        <template v-else><QrIcon class="mx-auto my-6 size-16 opacity-30" aria-hidden="true" /><p>{{ t('set.upiNone') }}</p></template>
      </div>
    </div>
  </FormCard>
</template>
