<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import FormCard from '../../shared/ui/FormCard.vue';
import Field from '../../shared/ui/Field.vue';
import LogoUpload from './LogoUpload.vue';
import { useOutletPatch } from './useOutletPatch.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { t } from '../../shared/i18n/index.ts';
import { changed } from '../manage/diff.ts';

const { outlet } = useOutletRecord();
const save = useOutletPatch();
const f = reactive({ name: '', phone: '', address: '', upiVpa: '' });
const errors = ref<Record<string, string>>({});
watch(outlet, (o) => { if (o) Object.assign(f, { name: o.name, phone: o.phone ?? '', address: o.address ?? '', upiVpa: o.upiVpa ?? '' }); }, { immediate: true });

function submit() {
  const e: Record<string, string> = {};
  if (f.phone && !/^[0-9+ -]{6,20}$/.test(f.phone)) e.phone = t('err.validation_failed');
  if (f.upiVpa && !/^[A-Za-z0-9._-]{2,}@[A-Za-z0-9]{2,}$/.test(f.upiVpa)) e.upiVpa = t('err.validation_failed');
  errors.value = e;
  if (Object.keys(e).length) return;
  const body = changed({ name: f.name.trim(), phone: f.phone.trim(), address: f.address.trim(), upiVpa: f.upiVpa.trim() }, outlet.value as unknown as Record<string, unknown>);
  if (Object.keys(body).length) save.mutate(body);
}
</script>

<template>
  <FormCard :title="t('set.business')" :hint="t('set.businessHint')" :busy="save.isPending.value" @submit="submit">
    <Field :label="t('set.logo')"><LogoUpload :logo="outlet?.logo ?? null" :busy="save.isPending.value" @change="(logo) => save.mutate({ logo })" @remove="save.mutate({ removeLogo: true })" /></Field>
    <Field :label="t('common.name')" v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="100" /></Field>
    <div class="grid gap-4 sm:grid-cols-2">
      <Field :label="t('set.phone')" :error="errors.phone" v-slot="{ id }"><input :id="id" v-model="f.phone" class="field num" inputmode="tel" autocomplete="off" /></Field>
      <Field :label="t('mg.upi')" :error="errors.upiVpa" hint="name@bank" v-slot="{ id }"><input :id="id" v-model="f.upiVpa" class="field" autocapitalize="none" autocomplete="off" /></Field>
    </div>
    <Field :label="t('mg.address')" v-slot="{ id }"><input :id="id" v-model="f.address" class="field" autocomplete="street-address" /></Field>
  </FormCard>
</template>
