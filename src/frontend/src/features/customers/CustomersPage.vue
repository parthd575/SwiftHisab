<script setup lang="ts">
import { BookUser as EmptyBookUser } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { HandCoins, History, Plus, Receipt } from 'lucide-vue-next';
import { parseRupees } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Field from '../../shared/ui/Field.vue';
import FormSheet from '../../shared/ui/FormSheet.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import CustomerSheet from './CustomerSheet.vue';
import { rank } from '../../shared/lib/keys.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t, type Key } from '../../shared/i18n/index.ts';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import { useOpenLink } from '../../shared/lib/openLink.ts';
import Kbd from '../../shared/ui/Kbd.vue';
import { useCustomer, useCustomers, useReceivePayment } from './customers.ts';
import InvoiceItem from '../history/InvoiceItem.vue';
import { useCustomerHistory } from '../history/history.ts';

const router = useRouter();
const list = useCustomers();
const q = ref(''), owing = ref<'all' | 'owing'>('all'), adding = ref(false), openId = ref<string | null>(null), receiving = ref(false);
const detail = useCustomer(() => openId.value);
const bills = useCustomerHistory(() => openId.value);
const receive = useReceivePayment(() => openId.value ?? '');
const amount = ref(''), method = ref<'cash' | 'upi'>('cash'), err = ref('');

const rows = computed(() => rank((list.data.value ?? []).filter((c) => owing.value === 'all' || c.balancePaise > 0), q.value, (c) => `${c.name} ${c.phone ?? ''}`));
const totalOwed = computed(() => (list.data.value ?? []).reduce((a, c) => a + Math.max(0, c.balancePaise), 0));
watch(receiving, (r) => { if (r) { amount.value = ''; err.value = ''; method.value = 'cash'; } });
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => { adding.value = true; } }]);
useOpenLink(() => true, (id) => { if (id === 'new') adding.value = true; });

function submit() {
  const paise = parseRupees(amount.value);
  const owed = detail.data.value?.balancePaise ?? 0;
  if (!paise) { err.value = t('err.required'); return; }
  if (paise > owed) { err.value = t('cust.tooMuch'); return; }
  receive.mutate({ amountPaise: paise, method: method.value }, { onSuccess: () => { receiving.value = false; toast(t('cust.received')); } });
}
const KIND: Record<string, Key> = { sale_credit: 'cust.k.sale', payment: 'cust.k.payment', credit_reversal: 'cust.k.reversal' };
</script>

<template>
  <main class="page space-y-4">
    <div class="card flex items-center gap-3 p-4">
      <div class="min-w-0 flex-1"><p class="text-sm text-ink-2">{{ t('cust.totalOwed') }}</p><p class="kpi"><Money :paise="totalOwed" /></p></div>
      <Btn variant="primary" @click="adding = true"><Plus class="size-5" aria-hidden="true" />{{ t('cust.new') }}<Kbd keys="n" /></Btn>
    </div>
    <div class="flex flex-wrap gap-3">
      <input v-model="q" class="field min-w-0 flex-1 basis-56" type="search" :placeholder="t('cust.search')" :aria-label="t('cust.search')" autocomplete="off" />
      <div class="w-full sm:w-72"><Segmented v-model="owing" :options="[{ value: 'all', label: t('cust.all') }, { value: 'owing', label: t('cust.owing') }]" :label="t('cust.title')" /></div>
    </div>
    <AsyncState :icon="EmptyBookUser" :q="list" :is-empty="() => rows.length === 0" :empty="t('cust.none')">
      <template #empty><Btn v-if="!q" variant="primary" class="mt-3" @click="adding = true"><Plus class="size-5" aria-hidden="true" />{{ t('cust.new') }}</Btn></template>
      <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        <ListRow v-for="c in rows" :key="c.id" @open="openId = c.id">
          <span class="min-w-0 flex-1"><span class="block break-words font-medium">{{ c.name }}</span><span class="num block text-sm text-ink-2">{{ c.phone }}</span></span>
          <Chip v-if="owing === 'owing' && c.balancePaise > 0" tone="danger">{{ t('cust.owes') }} <Money :paise="c.balancePaise" /></Chip>
          <Chip v-else-if="c.balancePaise < 0" tone="info">{{ t('cust.advance') }} <Money :paise="-c.balancePaise" /></Chip>
        </ListRow>
      </ul>
    </AsyncState>

    <CustomerSheet :open="adding" create-only @close="adding = false" @pick="(c) => { adding = false; openId = c?.id ?? null; }" />

    <Sheet :open="!!openId" :title="detail.data.value?.name ?? t('cust.title')" @close="openId = null">
      <AsyncState :q="detail">
        <template #default="{ data: c }">
          <div class="space-y-4">
            <div class="rounded-card bg-sunk p-4 text-center">
              <p class="text-sm text-ink-2">{{ c.balancePaise >= 0 ? t('cust.owes') : t('cust.advance') }}</p>
              <p class="font-display text-4xl font-bold"><Money :paise="Math.abs(c.balancePaise)" /></p>
              <p v-if="c.phone" class="num mt-1 text-ink-2">{{ c.phone }}</p>
            </div>
            <Btn v-if="c.balancePaise > 0" variant="primary" lg class="w-full" @click="receiving = true"><HandCoins class="size-5" aria-hidden="true" />{{ t('cust.receive') }}</Btn>
            <!-- The khata only records credit and its repayments; a customer who always pays on the spot has bills and no entries. -->
            <section class="space-y-2">
              <h3 class="font-semibold">{{ t('cust.recentBills') }}</h3>
              <AsyncState :icon="Receipt" :q="bills" :is-empty="(d) => d.invoices.length === 0" :empty="t('cust.noBills')">
                <template #default="{ data: h }">
                  <ul class="space-y-2"><InvoiceItem v-for="r in h.invoices.slice(0, 5)" :key="r.id" :r="r" hide-customer /></ul>
                </template>
              </AsyncState>
            </section>
            <Btn lg class="w-full" @click="router.push(`/customers/${c.id}`)"><History class="size-5" aria-hidden="true" />{{ t('hist.fullHistory') }}</Btn>
            <section v-if="c.ledger.length">
              <h3 class="font-semibold">{{ t('cust.history') }}</h3>
              <ul class="max-h-[40dvh] divide-y divide-line overflow-y-auto">
                <li v-for="e in c.ledger" :key="e.id" class="flex items-center justify-between gap-3 py-2">
                  <span><span class="block">{{ t(KIND[e.kind]!) }}<span v-if="e.method && e.kind === 'payment'" class="text-ink-2"> · {{ e.method }}</span></span>
                    <span class="num block text-sm text-ink-2">{{ new Date(e.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }}<template v-if="e.note"> · {{ e.note }}</template></span></span>
                  <Money :paise="e.amountPaise" class="font-semibold" :class="e.amountPaise > 0 ? 'text-danger' : 'text-ok'" />
                </li>
              </ul>
            </section>
          </div>
        </template>
      </AsyncState>
    </Sheet>

    <FormSheet :open="receiving" :title="t('cust.receive')" :busy="receive.isPending.value" @close="receiving = false" @submit="submit">
      <Field required :label="`${t('pay.amount')} (₹)`" :error="err" :hint="detail.data.value ? `${t('cust.owes')}: ₹${detail.data.value.balancePaise / 100}` : undefined" v-slot="{ id }"><input :id="id" v-model="amount" class="field num text-2xl" inputmode="decimal" autocomplete="off" autofocus /></Field>
      <Segmented v-model="method" :options="[{ value: 'cash', label: t('pay.cash') }, { value: 'upi', label: t('pay.upi') }]" :label="t('pay.method')" />
    </FormSheet>
  </main>
</template>
