<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { roleAtLeast } from '@pos/shared';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Btn from '../../shared/ui/Btn.vue';
import { t, type Key } from '../../shared/i18n/index.ts';
import type { Role, StaffUser } from '../../shared/api/types.ts';

const props = defineProps<{ open: boolean; user: StaffUser | null; actorRole: Role; outlets: { id: string; name: string }[]; currentOutlet: string; busy?: boolean }>();
const emit = defineEmits<{ close: []; save: [body: Record<string, unknown>] }>();

const f = reactive({ name: '', role: 'captain' as Role, staffCode: '', pin: '', outletIds: [] as string[] });
const errors = ref<Record<string, string>>({});
watch(() => props.open, (o) => {
  if (!o) return;
  const u = props.user;
  Object.assign(f, { name: u?.name ?? '', role: u?.role ?? 'captain', staffCode: u?.staffCode ?? '', pin: '', outletIds: u ? [...u.outletIds] : [props.currentOutlet] });
  errors.value = {};
});

// Owners can grant any role; managers only roles below their own (the server enforces the same rule).
const roles = computed(() => (['owner', 'manager', 'cashier', 'captain'] as Role[]).filter((r) => props.actorRole === 'owner' || (roleAtLeast(props.actorRole, 'manager') && !roleAtLeast(r, props.actorRole)))
  .map((r) => ({ value: r, label: t(`mg.role.${r}` as Key) })));
const toggle = (id: string) => { f.outletIds = f.outletIds.includes(id) ? f.outletIds.filter((x) => x !== id) : [...f.outletIds, id]; };

function submit() {
  const e: Record<string, string> = {};
  if (!f.name.trim()) e.name = t('err.required');
  if (!props.user && !/^[A-Za-z0-9]{1,20}$/.test(f.staffCode)) e.staffCode = t('err.validation_failed');
  if ((!props.user || f.pin) && !/^[0-9]{4,6}$/.test(f.pin)) e.pin = t('err.validation_failed');
  if (!f.outletIds.length) e.outletIds = t('err.required');
  errors.value = e;
  if (Object.keys(e).length) return;
  emit('save', props.user
    ? { name: f.name.trim(), role: f.role, outletIds: f.outletIds, ...(f.pin ? { pin: f.pin } : {}) }
    : { name: f.name.trim(), role: f.role, staffCode: f.staffCode.toUpperCase(), pin: f.pin, outletIds: f.outletIds });
}
</script>

<template>
  <FormSheet :open="open" :title="user ? t('mg.editStaff') : t('mg.addStaff')" :busy="busy" @close="emit('close')" @submit="submit">
    <Field :label="t('common.name')" required :error="errors.name" v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="100" autocomplete="off" /></Field>
    <Field :label="t('mg.role')"><Segmented v-model="f.role" :options="roles" :label="t('mg.role')" /></Field>
    <Field :label="t('mg.code')" :required="!user" :error="errors.staffCode" :hint="t('mg.codeHint')" v-slot="{ id }"><input :id="id" v-model="f.staffCode" class="field" :disabled="!!user" autocapitalize="characters" maxlength="20" autocomplete="off" /></Field>
    <Field :label="t('mg.pinNew')" :required="!user" :error="errors.pin" :hint="user ? t('mg.pinKeep') : undefined" v-slot="{ id }">
      <input :id="id" v-model="f.pin" class="field num" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" />
    </Field>
    <div v-if="outlets.length > 1">
      <p class="label">{{ t('mg.outlets') }}</p>
      <div class="flex flex-wrap gap-2"><Btn v-for="o in outlets" :key="o.id" :variant="f.outletIds.includes(o.id) ? 'selected' : 'secondary'" :aria-pressed="f.outletIds.includes(o.id)" @click="toggle(o.id)">{{ o.name }}</Btn></div>
      <p v-if="errors.outletIds" class="mt-1 text-sm text-danger" role="alert">{{ errors.outletIds }}</p>
    </div>
  </FormSheet>
</template>
