<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import type { BusinessType } from '@pos/shared';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import TypePicker from './TypePicker.vue';
import { useCreateClient, type AdminClient, type Credentials } from './adminApi.ts';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: []; created: [client: AdminClient, owner: Credentials] }>();

const f = reactive({ name: '', slug: '', type: 'restaurant' as BusinessType, ownerName: '', email: '', phone: '', city: '', plan: 'pro' as 'free' | 'pro', trialDays: 14 });
const slugTouched = ref(false), errors = ref<Record<string, string>>({});
const create = useCreateClient();
watch(() => props.open, (o) => { if (o) { Object.assign(f, { name: '', slug: '', type: 'restaurant', ownerName: '', email: '', phone: '', city: '', plan: 'pro', trialDays: 14 }); slugTouched.value = false; errors.value = {}; } });
// The business code staff type at login: derived from the name until someone edits it.
watch(() => f.name, (n) => { if (!slugTouched.value) f.slug = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); });

function submit() {
  const e: Record<string, string> = {};
  if (f.name.trim().length < 2) e.name = 'Enter the business name.';
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(f.slug)) e.slug = 'Use 3-40 lowercase letters, numbers or hyphens.';
  if (!f.ownerName.trim()) e.ownerName = 'Enter the owner name.';
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email.';
  errors.value = e;
  if (Object.keys(e).length) return;
  create.mutate({
    name: f.name.trim(), slug: f.slug, businessType: f.type, plan: f.plan, trialDays: f.trialDays,
    owner: { name: f.ownerName.trim(), email: f.email.trim() }, ...(f.phone ? { contactPhone: f.phone } : {}), ...(f.city ? { city: f.city.trim() } : {}),
  }, { onSuccess: (r) => emit('created', r.client, r.owner) });
}
</script>

<template>
  <FormSheet :open="open" title="New client" submit-label="Create client" :busy="create.isPending.value" @close="emit('close')" @submit="submit">
    <Field label="Business type"><TypePicker v-model="f.type" /></Field>
    <Field label="Business name" required :error="errors.name" v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="100" autocomplete="off" /></Field>
    <Field label="Business code" required :error="errors.slug" hint="Staff type this to sign in. It cannot be changed later." v-slot="{ id }"><input :id="id" v-model="f.slug" class="field" autocapitalize="none" autocomplete="off" @input="slugTouched = true" /></Field>
    <Field label="Owner name" required :error="errors.ownerName" v-slot="{ id }"><input :id="id" v-model="f.ownerName" class="field" autocomplete="off" /></Field>
    <Field label="Owner email" required :error="errors.email" v-slot="{ id }"><input :id="id" v-model="f.email" type="email" class="field" autocomplete="off" /></Field>
    <div class="grid grid-cols-2 gap-3">
      <Field label="Phone" v-slot="{ id }"><input :id="id" v-model="f.phone" class="field num" inputmode="tel" maxlength="20" autocomplete="off" /></Field>
      <Field label="City" v-slot="{ id }"><input :id="id" v-model="f.city" class="field" autocomplete="off" /></Field>
    </div>
    <Field label="Plan"><Segmented v-model="f.plan" label="Plan" :options="[{ value: 'pro', label: 'Pro' }, { value: 'free', label: 'Free' }]" /></Field>
    <Field label="Trial length (days)" v-slot="{ id }"><input :id="id" v-model.number="f.trialDays" class="field num" type="number" min="0" max="365" /></Field>
  </FormSheet>
</template>
