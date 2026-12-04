<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import FormCard from '../../shared/ui/FormCard.vue';
import Field from '../../shared/ui/Field.vue';
import UpiCard from './UpiCard.vue';
import LogoUpload from './LogoUpload.vue';
import { useOutletPatch } from './useOutletPatch.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { t } from '../../shared/i18n/index.ts';
import { changed } from '../manage/diff.ts';

const { outlet } = useOutletRecord();
const save = useOutletPatch();
const f = reactive({ name: '', phone: '', address: '' });
const errors = ref<Record<string, string>>({});
watch(outlet, (o) => { if (o) Object.assign(f, { name: o.name, phone: o.phone ?? '', address: o.address ?? '' }); }, { immediate: true });

function submit() {
  const e: Record<string, string> = {};
  if (f.phone && !/^[0-9+ -]{6,20}$/.test(f.phone)) e.phone = t('err.validation_failed');
  errors.value = e;
  if (Object.keys(e).length) return;
  const body = changed({ name: f.name.trim(), phone: f.phone.trim(), address: f.address.trim() }, outlet.value as unknown as Record<string, unknown>);
  if (Object.keys(body).length) save.mutate(body);
}
</script>

<template>
  <FormCard :title="t('set.business')" :hint="t('set.businessHint')" :busy="save.isPending.value" @submit="submit">
    <Field :label="t('set.logo')"><LogoUpload :logo="outlet?.logo ?? null" :busy="save.isPending.value" @change="(logo) => save.mutate({ logo })" @remove="save.mutate({ removeLogo: true })" /></Field>
    <Field :label="t('common.name')" v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="100" /></Field>
    <Field :label="t('set.phone')" :error="errors.phone" v-slot="{ id }"><input :id="id" v-model="f.phone" class="field num" inputmode="tel" autocomplete="off" /></Field>
    <Field :label="t('mg.address')" v-slot="{ id }"><input :id="id" v-model="f.address" class="field" autocomplete="street-address" /></Field>
  </FormCard>
  <UpiCard />
</template>
