<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ArrowLeft, Ban, ExternalLink, KeyRound, Play } from 'lucide-vue-next';
import type { BusinessType } from '@pos/shared';
import AdminLayout from './AdminLayout.vue';
import CredentialsSheet from './CredentialsSheet.vue';
import TypePicker from './TypePicker.vue';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import ConfirmSheet from '../../shared/ui/ConfirmSheet.vue';
import Field from '../../shared/ui/Field.vue';
import FormCard from '../../shared/ui/FormCard.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import { subView } from '../settings/subscription.ts';
import { TYPE_META } from '../../shared/lib/profile.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t } from '../../shared/i18n/index.ts';
import { fmtDate, fmtDateTime, useActivity, useClient, useEditClient, useImpersonate, useResetOwner, type Credentials } from './adminApi.ts';
import FormSheet from '../../shared/ui/FormSheet.vue';

const props = defineProps<{ id: string }>();
const q = useClient(() => props.id), activity = useActivity(() => props.id);
const edit = useEditClient(() => props.id), reset = useResetOwner(() => props.id);

const f = reactive({ name: '', contactPhone: '', city: '', notes: '' });
watch(() => q.data.value, (c) => { if (c) Object.assign(f, { name: c.name, contactPhone: c.contactPhone ?? '', city: c.city ?? '', notes: c.notes ?? '' }); }, { immediate: true });
const saveProfile = () => edit.mutate({ name: f.name.trim(), contactPhone: f.contactPhone.trim() || null, city: f.city.trim() || null, notes: f.notes.trim() || null }, { onSuccess: () => toast('Saved') });

const impersonate = useImpersonate(() => props.id);
const opening = ref(false), reason = ref('');
// Open the borrowed session in its own tab. The tab is opened first (a click allows it), then pointed at the app with the token in the URL fragment, which is never sent to a server.
function openAsAdmin() {
  const win = window.open('', '_blank');
  impersonate.mutate(reason.value.trim(), {
    onSuccess: (r) => { if (win) win.location.href = `/impersonate#${r.accessToken}`; else toast('Allow pop-ups to open the client'); opening.value = false; reason.value = ''; activity.refetch(); },
    onError: () => win?.close(),
  });
}
const confirm = ref<null | 'suspend' | 'resume' | 'reset' | 'type'>(null), pendingType = ref<BusinessType | null>(null), creds = ref<Credentials | null>(null);
const done = (msg: string) => ({ onSuccess: () => { confirm.value = null; toast(msg); } });

const extend = (days: number, activate = false) => edit.mutate({ extendDays: days, ...(activate ? { subscriptionStatus: 'active' } : {}) }, done(activate ? 'Subscription activated' : `Extended by ${days} days`));
const setType = (b: BusinessType, c: { businessType: BusinessType; invoiceCount: number }) => {
  if (b === c.businessType) return;
  pendingType.value = b;
  if (c.invoiceCount > 0) confirm.value = 'type'; else edit.mutate({ businessType: b }, { onSuccess: () => toast('Business type changed') });
};
const typeLabel = computed(() => (pendingType.value ? t(TYPE_META[pendingType.value].label) : ''));
const ACTIONS: Record<string, string> = { 'client.created': 'Client created', 'client.updated': 'Details changed', 'client.owner_password_reset': 'Admin password reset', 'client.impersonated': 'Opened as admin', 'impersonation.write': 'Change made while viewing as admin' };
const statusOptions = [{ value: 'trial', label: 'Trial' }, { value: 'active', label: 'Active' }, { value: 'past_due', label: 'Past due' }, { value: 'cancelled', label: 'Cancelled' }] as const;
</script>

<template>
  <AdminLayout>
    <RouterLink to="/admin" class="btn btn-ghost -ml-3 w-fit"><ArrowLeft class="size-5" aria-hidden="true" />All clients</RouterLink>
    <AsyncState :q="q">
      <template #default="{ data: c }">
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="text-2xl font-bold">{{ c.name }}</h1>
          <Chip tone="neutral" :icon="TYPE_META[c.businessType].icon">{{ t(TYPE_META[c.businessType].label) }}</Chip>
          <Chip :tone="subView(c.subscription).tone" :icon="subView(c.subscription).icon">{{ subView(c.subscription).text }}</Chip>
          <Chip v-if="c.suspended" tone="danger" :icon="Ban">Suspended</Chip>
        </div>
        <p class="-mt-3 text-ink-2">Code <span class="num font-semibold text-ink">{{ c.slug }}</span> · {{ c.staffCount }} staff · {{ c.outletCount }} outlet(s) · {{ c.invoiceCount }} invoices · Last sign-in {{ fmtDateTime(c.lastLoginAt) }}</p>

        <div class="grid gap-5 xl:grid-cols-2">
          <FormCard title="Subscription" hint="Dates are worked out by the server in Indian time." no-save>
            <dl class="grid grid-cols-2 gap-3 rounded-card bg-sunk p-4">
              <div><dt class="text-sm text-ink-2">Paid period ends</dt><dd class="font-semibold">{{ fmtDate(c.stored.endsAt) }}</dd></div>
              <div><dt class="text-sm text-ink-2">View-only after</dt><dd class="font-semibold">{{ c.subscription.graceEndsOn }}</dd></div>
            </dl>
            <div class="flex flex-wrap gap-2">
              <Btn variant="primary" :loading="edit.isPending.value" @click="extend(365, true)">Activate + 1 year</Btn>
              <Btn @click="extend(30)">+ 30 days</Btn><Btn @click="extend(90)">+ 90 days</Btn><Btn @click="extend(365)">+ 1 year</Btn>
            </div>
            <Field label="Status"><Segmented :model-value="c.stored.status" label="Status" :options="[...statusOptions]" @update:model-value="(v) => edit.mutate({ subscriptionStatus: v })" /></Field>
            <Field label="Plan"><Segmented :model-value="c.stored.plan" label="Plan" :options="[{ value: 'pro', label: 'Pro' }, { value: 'free', label: 'Free' }]" @update:model-value="(v) => edit.mutate({ plan: v })" /></Field>
          </FormCard>

          <FormCard title="Business type" hint="Decides which screens load after this business signs in." no-save>
            <TypePicker :model-value="c.businessType" @update:model-value="(b) => setType(b, c)" />
            <p v-if="c.invoiceCount > 0" class="rounded-ctl bg-info-soft p-3 text-info">This business has {{ c.invoiceCount }} invoice(s), so changing its type needs an extra confirmation.</p>
          </FormCard>

          <FormCard title="Details" :busy="edit.isPending.value" @submit="saveProfile">
            <Field label="Business name" v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="100" /></Field>
            <div class="grid grid-cols-2 gap-3">
              <Field label="Phone" v-slot="{ id }"><input :id="id" v-model="f.contactPhone" class="field num" inputmode="tel" maxlength="20" /></Field>
              <Field label="City" v-slot="{ id }"><input :id="id" v-model="f.city" class="field" maxlength="60" /></Field>
            </div>
            <Field label="Internal notes" hint="Only SwiftHisab staff see this." v-slot="{ id }"><textarea :id="id" v-model="f.notes" class="field min-h-24" maxlength="2000" /></Field>
          </FormCard>

          <FormCard title="Access" :hint="`Owner: ${c.ownerName ?? '-'} · ${c.ownerEmail ?? '-'}`" no-save>
            <div class="flex flex-wrap gap-2">
              <Btn variant="primary" @click="opening = true"><ExternalLink class="size-5" aria-hidden="true" />Open as admin</Btn>
              <Btn @click="confirm = 'reset'"><KeyRound class="size-5" aria-hidden="true" />Reset admin password</Btn>
              <Btn v-if="!c.suspended" variant="danger" @click="confirm = 'suspend'"><Ban class="size-5" aria-hidden="true" />Suspend</Btn>
              <Btn v-else variant="primary" @click="confirm = 'resume'"><Play class="size-5" aria-hidden="true" />Resume</Btn>
            </div>
            <p class="text-sm text-ink-2">Open as admin gives you full read and write access to this business's data and settings, in a new tab, for one hour. Everything you change is recorded in the activity log below.</p>
            <p class="text-sm text-ink-2">Suspending blocks every sign-in for this business (staff included). It is for abuse or a stopped account; an expired plan only turns the app view-only.</p>
          </FormCard>
        </div>

        <section class="card p-4 lg:p-6" aria-labelledby="act">
          <h2 id="act" class="mb-3 text-lg font-semibold">Activity</h2>
          <AsyncState :q="activity" :is-empty="(d) => d.length === 0" empty="No super admin activity yet.">
            <template #default="{ data: rows }">
              <ul class="divide-y divide-line">
                <li v-for="r in rows" :key="r.id" class="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
                  <span><span class="font-medium">{{ ACTIONS[r.action] ?? r.action }}</span> <span class="text-ink-2">by {{ r.detail.by }}</span>
                    <span v-if="r.detail.changes" class="block break-words text-sm text-ink-2">{{ JSON.stringify(r.detail.changes) }}</span></span>
                  <time class="text-sm text-ink-2" :datetime="r.at">{{ fmtDateTime(r.at) }}</time>
                </li>
              </ul>
            </template>
          </AsyncState>
        </section>

        <ConfirmSheet :open="confirm === 'suspend'" title="Suspend this business?" :message="`Nobody at ${c.name} will be able to sign in until you resume it.`" confirm-label="Suspend" :busy="edit.isPending.value" @close="confirm = null" @confirm="edit.mutate({ suspended: true }, done('Suspended'))" />
        <ConfirmSheet :open="confirm === 'resume'" title="Resume this business?" :message="`${c.name} will be able to sign in again.`" confirm-label="Resume" :busy="edit.isPending.value" @close="confirm = null" @confirm="edit.mutate({ suspended: false }, done('Resumed'))" />
        <ConfirmSheet :open="confirm === 'reset'" title="Reset the admin's password?" message="The current password stops working immediately. You get a new temporary password to hand over." confirm-label="Reset password" :busy="reset.isPending.value" @close="confirm = null" @confirm="reset.mutate(undefined, { onSuccess: (r) => { confirm = null; creds = r; } })" />
        <ConfirmSheet :open="confirm === 'type'" :title="`Change to ${typeLabel}?`" :message="`${c.name} already has ${c.invoiceCount} invoice(s). Their screens, tax defaults and menu structure follow the type, so only do this to correct a mistake.`" confirm-label="Change type" :busy="edit.isPending.value" @close="confirm = null; pendingType = null" @confirm="edit.mutate({ businessType: pendingType, force: true }, done('Business type changed'))" />
      </template>
    </AsyncState>
    <FormSheet :open="opening" title="Open as admin" :busy="impersonate.isPending.value" submit-label="Open in new tab" @close="opening = false" @submit="openAsAdmin">
      <p class="rounded-ctl bg-info-soft p-3 text-info">You will see and can change everything this business's admin can, including bills and settings. Changes are real and are logged against your name.</p>
      <Field label="Why are you opening it? (kept in the log)" v-slot="{ id }"><input :id="id" v-model="reason" class="field" maxlength="200" autocomplete="off" /></Field>
    </FormSheet>
    <CredentialsSheet :creds="creds" title="New temporary password" @close="creds = null" />
  </AdminLayout>
</template>
