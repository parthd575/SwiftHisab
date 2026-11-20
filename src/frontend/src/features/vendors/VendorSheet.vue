<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import { t } from '../../shared/i18n/index.ts';
import type { VendorDetail } from './vendors.ts';

const props = defineProps<{ open: boolean; vendor: VendorDetail | null; busy?: boolean }>();
const emit = defineEmits<{ close: []; save: [body: Record<string, unknown>]; remove: [] }>();
const f = reactive({ name: '', phone: '', contactPerson: '', category: '', gstin: '', address: '', notes: '' });
const err = ref<Record<string, string>>({});
watch(() => props.open, (o) => {
  if (!o) return;
  const v = props.vendor;
  Object.assign(f, { name: v?.name ?? '', phone: v?.phone ?? '', contactPerson: v?.contactPerson ?? '', category: v?.category ?? '', gstin: v?.gstin ?? '', address: v?.address ?? '', notes: v?.notes ?? '' });
  err.value = {};
});
function submit() {
  const e: Record<string, string> = {};
  if (!f.name.trim()) e.name = t('err.required');
  if (f.phone && !/^[0-9+]{8,15}$/.test(f.phone)) e.phone = t('cust.badPhone');
  if (f.gstin && !/^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/.test(f.gstin.toUpperCase())) e.gstin = t('err.validation_failed');
  err.value = e;
  if (Object.keys(e).length) return;
  const n = (s: string) => s.trim() || null;
  emit('save', { name: f.name.trim(), phone: n(f.phone), contactPerson: n(f.contactPerson), category: n(f.category), gstin: f.gstin.trim() ? f.gstin.trim().toUpperCase() : null, address: n(f.address), notes: n(f.notes) });
}
</script>

<template>
  <FormSheet :open="open" :title="vendor ? t('vend.edit') : t('vend.new')" :busy="busy" :remove-label="vendor ? t('common.remove') : undefined" @close="emit('close')" @submit="submit" @remove="emit('remove')">
    <Field required :label="t('common.name')" :error="err.name" v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="100" autocomplete="off" autofocus /></Field>
    <div class="grid grid-cols-2 gap-3">
      <Field :label="t('cust.phone')" :error="err.phone" v-slot="{ id }"><input :id="id" v-model="f.phone" class="field num" inputmode="tel" maxlength="15" autocomplete="off" /></Field>
      <Field :label="t('vend.person')" v-slot="{ id }"><input :id="id" v-model="f.contactPerson" class="field" maxlength="100" autocomplete="off" /></Field>
    </div>
    <Field :label="t('vend.category')" :hint="t('vend.categoryHint')" v-slot="{ id }"><input :id="id" v-model="f.category" class="field" maxlength="60" autocomplete="off" /></Field>
    <Field :label="t('vend.gstin')" :error="err.gstin" v-slot="{ id }"><input :id="id" v-model="f.gstin" class="field num uppercase" maxlength="15" autocomplete="off" /></Field>
    <Field :label="t('vend.address')" v-slot="{ id }"><input :id="id" v-model="f.address" class="field" maxlength="300" autocomplete="off" /></Field>
    <Field :label="t('vend.notes')" v-slot="{ id }"><textarea :id="id" v-model="f.notes" class="field min-h-20" maxlength="500" /></Field>
  </FormSheet>
</template>
