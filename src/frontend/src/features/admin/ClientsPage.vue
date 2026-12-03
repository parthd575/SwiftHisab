<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Plus, Search } from 'lucide-vue-next';
import { BUSINESS_TYPES, type BusinessType } from '@pos/shared';
import AdminLayout from './AdminLayout.vue';
import ClientSheet from './ClientSheet.vue';
import CredentialsSheet from './CredentialsSheet.vue';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import { needsAttention, subView } from '../settings/subscription.ts';
import { TYPE_META } from '../../shared/lib/profile.ts';
import { rank } from '../../shared/lib/keys.ts';
import { t } from '../../shared/i18n/index.ts';
import { fmtDateTime, useClients, type AdminClient, type Credentials } from './adminApi.ts';

const router = useRouter();
const q = useClients();
const search = ref(''), type = ref<'all' | BusinessType>('all'), attention = ref(false), creating = ref(false);
const creds = ref<Credentials | null>(null), openAfter = ref('');

const all = computed(() => q.data.value ?? []);
const attn = (c: AdminClient) => c.suspended || needsAttention(c.subscription);
const stats = computed(() => [
  { label: 'Clients', n: all.value.length },
  { label: 'Active', n: all.value.filter((c) => c.subscription.status === 'active').length },
  { label: 'On trial', n: all.value.filter((c) => c.subscription.status === 'trial').length },
  { label: 'Need attention', n: all.value.filter(attn).length },
]);
const shown = computed(() => rank(all.value.filter((c) => (type.value === 'all' || c.businessType === type.value) && (!attention.value || attn(c))), search.value,
  (c) => `${c.name} ${c.slug} ${c.city ?? ''} ${c.ownerName ?? ''} ${c.ownerEmail ?? ''} ${c.contactPhone ?? ''}`));
const typeOptions = [{ value: 'all' as const, label: 'All' }, ...BUSINESS_TYPES.map((b) => ({ value: b, label: t(TYPE_META[b].label) }))];
// The password is shown once, here; the client's own page opens when the sheet is closed.
function created(c: AdminClient, owner: Credentials) { creating.value = false; creds.value = owner; openAfter.value = c.id; }
function closeCreds() { creds.value = null; if (openAfter.value) router.push(`/admin/clients/${openAfter.value}`); openAfter.value = ''; }
</script>

<template>
  <AdminLayout>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-bold">Clients</h1>
      <Btn variant="primary" @click="creating = true"><Plus class="size-5" aria-hidden="true" />New client</Btn>
    </div>

    <dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div v-for="s in stats" :key="s.label" class="card p-4"><dt class="text-sm text-ink-2">{{ s.label }}</dt><dd class="num text-3xl font-bold">{{ s.n }}</dd></div>
    </dl>

    <div class="flex flex-wrap items-center gap-3">
      <label class="relative min-w-0 flex-1 basis-64"><span class="sr-only">Search clients</span>
        <Search class="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-2" aria-hidden="true" />
        <input v-model="search" class="field !pl-10" type="search" placeholder="Search name, code, city, admin, phone" autocomplete="off" />
      </label>
      <div class="w-full sm:w-[30rem]"><Segmented v-model="type" :options="typeOptions" label="Business type" /></div>
      <Btn :variant="attention ? 'selected' : 'secondary'" :aria-pressed="attention" @click="attention = !attention">Needs attention</Btn>
    </div>

    <AsyncState :q="q" :is-empty="() => shown.length === 0" empty="No clients match.">
      <ul class="grid gap-2 xl:grid-cols-2">
        <ListRow v-for="c in shown" :key="c.id" @open="router.push(`/admin/clients/${c.id}`)">
          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-2"><span class="truncate font-semibold">{{ c.name }}</span><Chip v-if="c.suspended" tone="danger">Suspended</Chip></span>
            <span class="block truncate text-sm text-ink-2"><span class="num">{{ c.slug }}</span><template v-if="c.city"> · {{ c.city }}</template> · {{ c.ownerName }}</span>
            <span class="block text-sm text-ink-2">Last sign-in: {{ fmtDateTime(c.lastLoginAt) }}</span>
          </span>
          <span class="flex shrink-0 flex-col items-end gap-1.5">
            <Chip tone="neutral" :icon="TYPE_META[c.businessType].icon">{{ t(TYPE_META[c.businessType].label) }}</Chip>
            <Chip :tone="subView(c.subscription).tone" :icon="subView(c.subscription).icon">{{ subView(c.subscription).short }}</Chip>
          </span>
        </ListRow>
      </ul>
    </AsyncState>

    <ClientSheet :open="creating" @close="creating = false" @created="created" />
    <CredentialsSheet :creds="creds" title="Admin login created" @close="closeCreds" />
  </AdminLayout>
</template>
