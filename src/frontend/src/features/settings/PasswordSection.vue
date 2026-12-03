<script setup lang="ts">
import { reactive, ref } from 'vue';
import FormCard from '../../shared/ui/FormCard.vue';
import Field from '../../shared/ui/Field.vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { t } from '../../shared/i18n/index.ts';
import { toast } from '../../shared/lib/toast.ts';

/** Your own sign-in password. Changing it signs out your other devices; this one stays signed in. */
const f = reactive({ current: '', next: '', again: '' });
const errors = ref<Record<string, string>>({});
const save = useAction((body: { currentPassword: string; newPassword: string }, key) => api('POST', '/me/password', { body, key }), {
  onSuccess: () => { Object.assign(f, { current: '', next: '', again: '' }); toast(t('pwd.changed')); },
});

function submit() {
  const e: Record<string, string> = {};
  if (!f.current) e.current = t('common.required');
  if (f.next.length < 10) e.next = t('pwd.short');
  else if (f.again !== f.next) e.again = t('pwd.mismatch');
  errors.value = e;
  if (!Object.keys(e).length) save.mutate({ currentPassword: f.current, newPassword: f.next });
}
</script>

<template>
  <FormCard :title="t('pwd.title')" :hint="t('pwd.hint')" :busy="save.isPending.value" @submit="submit">
    <Field :label="t('pwd.current')" :error="errors.current" v-slot="{ id }"><input :id="id" v-model="f.current" type="password" class="field max-w-sm" autocomplete="current-password" /></Field>
    <Field :label="t('pwd.new')" :error="errors.next" :hint="t('pwd.short')" v-slot="{ id }"><input :id="id" v-model="f.next" type="password" class="field max-w-sm" autocomplete="new-password" /></Field>
    <Field :label="t('pwd.again')" :error="errors.again" v-slot="{ id }"><input :id="id" v-model="f.again" type="password" class="field max-w-sm" autocomplete="new-password" /></Field>
  </FormCard>
</template>
