<script setup lang="ts">
import { ref, watch } from 'vue';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import NamesFields from './NamesFields.vue';
import { t } from '../../shared/i18n/index.ts';
import type { Names } from '../../shared/api/types.ts';

/** One sheet for every "just a name" entity: category, floor, station. */
const props = defineProps<{ open: boolean; title: string; name: string; names?: Names; translatable?: boolean; busy?: boolean; removable?: boolean }>();
const emit = defineEmits<{ close: []; save: [v: { name: string; names: Names }]; remove: [] }>();
const name = ref('');
const names = ref<Names>({});
const error = ref('');
watch(() => props.open, (o) => { if (o) { name.value = props.name; names.value = { ...props.names }; error.value = ''; } });
function submit() {
  if (!name.value.trim()) { error.value = t('err.required'); return; }
  emit('save', { name: name.value.trim(), names: names.value });
}
</script>

<template>
  <FormSheet :open="open" :title="title" :busy="busy" :remove-label="removable ? t('common.remove') : undefined" @close="emit('close')" @submit="submit" @remove="emit('remove')">
    <Field :label="t('common.name')" required :error="error" v-slot="{ id }"><input :id="id" v-model="name" class="field" maxlength="80" autocomplete="off" /></Field>
    <NamesFields v-if="translatable" v-model="names" :source="name" />
  </FormSheet>
</template>
