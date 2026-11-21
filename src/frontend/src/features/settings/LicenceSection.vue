<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import FormCard from '../../shared/ui/FormCard.vue';
import Field from '../../shared/ui/Field.vue';
import DocumentCard from './DocumentCard.vue';
import { useOutletPatch } from './useOutletPatch.ts';
import { useDocuments, useRemoveDocument, useUploadDocument } from './documents.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { t } from '../../shared/i18n/index.ts';
import { role } from '../../shared/lib/session.ts';
import { toast } from '../../shared/lib/toast.ts';
import { businessType } from '../../shared/lib/profile.ts';
import { changed } from '../manage/diff.ts';

/** GST and FSSAI registration: the numbers printed on bills, and the certificates themselves. Owner-only to change. */
const RULES = { gstin: /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/, fssaiNumber: /^[0-9]{14}$/ } as const;
const { outlet } = useOutletRecord();
const save = useOutletPatch();
const docs = useDocuments(), upload = useUploadDocument(), remove = useRemoveDocument();
const isOwner = computed(() => role() === 'owner');
const garage = businessType() === 'garage';
const f = reactive({ gstin: '', fssaiNumber: '' });
const errors = ref<Record<string, string>>({});
watch(outlet, (o) => { if (o) Object.assign(f, { gstin: o.gstin ?? '', fssaiNumber: o.fssaiNumber ?? '' }); }, { immediate: true });
const doc = (kind: 'gst' | 'fssai') => docs.data.value?.find((d) => d.kind === kind);

function submit() {
  const e: Record<string, string> = {};
  for (const k of Object.keys(RULES) as (keyof typeof RULES)[]) if (f[k] && !RULES[k].test(f[k].toUpperCase())) e[k] = t('err.validation_failed');
  errors.value = e;
  if (Object.keys(e).length) return;
  const body = changed({ gstin: f.gstin.trim().toUpperCase(), fssaiNumber: f.fssaiNumber.trim() }, outlet.value as unknown as Record<string, unknown>);
  if (Object.keys(body).length) save.mutate(body);
}
const up = (kind: 'gst' | 'fssai', file: File) => upload.mutate({ kind, file }, { onSuccess: () => toast(t('doc.saved')) });
const rm = (kind: 'gst' | 'fssai') => remove.mutate(kind, { onSuccess: () => toast(t('mg.removed')) });
</script>

<template>
  <div class="space-y-6">
    <FormCard :title="t('set.licences')" :hint="t('set.licencesHint')" :busy="save.isPending.value" @submit="submit">
      <p v-if="!isOwner" class="rounded-ctl bg-info-soft p-3 text-info">{{ t('mg.ownerOnly') }}</p>
      <fieldset :disabled="!isOwner" class="space-y-6 disabled:opacity-60">
        <div class="space-y-3">
          <Field :label="t('mg.gstin')" :error="errors.gstin" v-slot="{ id }"><input :id="id" v-model="f.gstin" class="field max-w-sm" autocapitalize="characters" maxlength="15" autocomplete="off" /></Field>
          <DocumentCard kind="gst" :doc="doc('gst')" :busy="upload.isPending.value" :readonly="!isOwner" @upload="(f) => up('gst', f)" @remove="rm('gst')" />
        </div>
        <div v-if="!garage" class="space-y-3">
          <Field :label="t('mg.fssai')" :error="errors.fssaiNumber" :hint="t('mg.fssaiHint')" v-slot="{ id }"><input :id="id" v-model="f.fssaiNumber" class="field num max-w-sm" inputmode="numeric" maxlength="14" autocomplete="off" /></Field>
          <DocumentCard kind="fssai" :doc="doc('fssai')" :busy="upload.isPending.value" :readonly="!isOwner" @upload="(f) => up('fssai', f)" @remove="rm('fssai')" />
        </div>
      </fieldset>
    </FormCard>
  </div>
</template>
