<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, MessageCircle, Phone, Plus, Store, Wallet } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import OrderSheet from './OrderSheet.vue';
import PaySheet from './PaySheet.vue';
import { PO_STATUS, usePayVendor, useSavePo, useVendorLedger } from './purchasing.ts';
import { telLink, useVendors, waLink } from './vendors.ts';
import { dateOnly, dateTime } from '../history/format.ts';
import { role } from '../../shared/lib/session.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t, type Key } from '../../shared/i18n/index.ts';
import { useBackKey } from '../../shared/lib/shortcuts.ts';

/** A vendor's account: what we owe them, their bills and our payments, and every order placed with them. */
const props = defineProps<{ id: string }>();
const router = useRouter();
const q = useVendorLedger(() => props.id);
const vendors = useVendors(), save = useSavePo(), pay = usePayVendor();
const canEdit = computed(() => !!role() && roleAtLeast(role()!, 'manager'));
const tab = ref<'bills' | 'payments' | 'orders'>('bills');
const ordering = ref(false), paying = ref<{ id: string; billNo: string | null; due: number } | 'account' | null>(null);
const back = () => (window.history.length > 1 ? router.back() : void router.push('/vendors'));
useBackKey(back, 'sc.g.global');
const TABS = computed(() => [{ value: 'bills' as const, label: t('po.bills') }, { value: 'payments' as const, label: t('po.payments') }, { value: 'orders' as const, label: t('po.orders') }]);

const onOrder = (body: { vendorId?: string; expectedOn: string | null; note: string | null; lines: { itemId: string; qty: number; unitCostPaise: number }[]; place: boolean }) =>
  save.mutate({ body: { ...body, vendorId: props.id } }, { onSuccess: (r) => { toast(t(body.place ? 'po.placed' : 'mg.saved')); ordering.value = false; void router.push(`/purchase/${(r as { id: string }).id}`); } });
const onPay = (body: object) => pay.mutate({ vendorId: props.id, body }, { onSuccess: () => { toast(t('po.paidOk')); paying.value = null; } });
const bill = computed(() => (paying.value && paying.value !== 'account' ? paying.value : null));
</script>

<template>
  <main class="page space-y-4">
    <button type="button" class="btn btn-ghost -ml-3 w-fit" @click="back"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('nav.vendors') }}</button>
    <AsyncState :icon="Store" :q="q" :is-empty="() => false" :empty="t('vend.empty')">
      <template #default="{ data: d }">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <h1 class="text-2xl font-bold">{{ d.vendor.name }}</h1>
            <p v-if="d.vendor.contactPerson" class="text-ink-2">{{ d.vendor.contactPerson }}</p>
            <p v-if="d.vendor.phone" class="flex flex-wrap items-center gap-3"><a :href="telLink(d.vendor.phone)" class="num inline-flex items-center gap-1 text-accent-strong underline"><Phone class="size-4" aria-hidden="true" />{{ d.vendor.phone }}</a>
              <a :href="waLink(d.vendor.phone)" target="_blank" rel="noopener" class="inline-flex items-center gap-1 text-accent-strong underline"><MessageCircle class="size-4" aria-hidden="true" />WhatsApp</a></p>
          </div>
          <Btn v-if="canEdit" variant="primary" @click="ordering = true"><Plus class="size-5" aria-hidden="true" />{{ t('po.new') }}</Btn>
        </header>

        <dl class="grid grid-cols-3 gap-3">
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ d.balancePaise >= 0 ? t('po.youOwe') : t('po.advance') }}</dt><dd class="text-2xl font-bold" :class="d.balancePaise > 0 ? 'text-danger' : ''"><Money :paise="Math.abs(d.balancePaise)" /></dd></div>
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('po.billed') }}</dt><dd class="text-2xl font-bold"><Money :paise="d.billedPaise" /></dd></div>
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('po.paidTotal') }}</dt><dd class="text-2xl font-bold"><Money :paise="d.paidPaise" /></dd></div>
        </dl>
        <Btn v-if="canEdit && d.balancePaise > 0" lg class="w-full sm:w-auto" @click="paying = 'account'"><Wallet class="size-5" aria-hidden="true" />{{ t('po.pay') }}</Btn>

        <Segmented v-model="tab" :options="TABS" :label="d.vendor.name" />
        <template v-if="tab === 'bills'">
          <ul v-if="d.bills.length" class="grid gap-2 lg:grid-cols-2">
            <ListRow v-for="b in d.bills" :key="b.id" @open="b.poId && router.push(`/purchase/${b.poId}`)">
              <span class="min-w-0 flex-1"><span class="block font-medium">{{ b.billNo ? t('po.billOf', { no: b.billNo }) : t('po.receipt') }}<template v-if="b.poNo"> · {{ t('po.title', { n: b.poNo }) }}</template></span><span class="block text-sm text-ink-2">{{ dateTime(b.receivedAt) }}</span></span>
              <span class="flex flex-col items-end gap-1"><Money :paise="b.amountPaise" class="font-bold" /><Chip :tone="b.duePaise <= 0 ? 'ok' : b.paidPaise > 0 ? 'accent' : 'danger'">{{ b.duePaise <= 0 ? t('hist.s.paid') : `${t('po.due')} ₹${b.duePaise / 100}` }}</Chip></span>
              <template v-if="canEdit && b.duePaise > 0" #end><Btn :aria-label="t('po.payBill')" @click="paying = { id: b.id, billNo: b.billNo, due: b.duePaise }"><Wallet class="size-5" aria-hidden="true" /></Btn></template>
            </ListRow>
          </ul>
          <p v-else class="card p-6 text-center text-ink-2">{{ t('po.noBills') }}</p>
        </template>
        <template v-else-if="tab === 'payments'">
          <ul v-if="d.payments.length" class="card divide-y divide-line px-4">
            <li v-for="p in d.payments" :key="p.id" class="flex items-center gap-3 py-3">
              <span class="min-w-0 flex-1"><span class="block font-medium">{{ p.method === 'bank' ? t('po.bank') : t(`pay.${p.method}` as Key) }}<template v-if="p.ref"> · {{ p.ref }}</template></span>
                <span class="block text-sm text-ink-2">{{ dateTime(p.paidAt) }}<template v-if="p.billNo"> · {{ t('po.billOf', { no: p.billNo }) }}</template><template v-else> · {{ t('po.onAccount') }}</template></span></span>
              <Money :paise="p.amountPaise" class="font-semibold text-ok" />
            </li>
          </ul>
          <p v-else class="card p-6 text-center text-ink-2">{{ t('po.noPayments') }}</p>
        </template>
        <template v-else>
          <ul v-if="d.orders.length" class="grid gap-2 lg:grid-cols-2">
            <ListRow v-for="o in d.orders" :key="o.id" @open="router.push(`/purchase/${o.id}`)">
              <span class="min-w-0 flex-1"><span class="flex items-center gap-2"><span class="num font-semibold">{{ t('po.title', { n: o.poNo }) }}</span><Chip :tone="PO_STATUS[o.status].tone">{{ t(PO_STATUS[o.status].label) }}</Chip></span>
                <span class="block text-sm text-ink-2">{{ dateOnly(o.createdAt) }}<template v-if="o.expectedOn"> · {{ t('po.expected') }} {{ dateOnly(o.expectedOn) }}</template></span></span>
              <Money :paise="o.orderedPaise" class="font-bold" />
            </ListRow>
          </ul>
          <p v-else class="card p-6 text-center text-ink-2">{{ t('po.none') }}</p>
        </template>

        <OrderSheet :open="ordering" :vendors="vendors.data.value ?? []" :vendor-id="id" :busy="save.isPending.value" @close="ordering = false" @save="onOrder" />
        <PaySheet :open="!!paying" :vendor-name="d.vendor.name" :due-paise="bill ? bill.due : Math.max(0, d.balancePaise)" :bill="bill" :busy="pay.isPending.value" @close="paying = null" @save="onPay" />
      </template>
    </AsyncState>
  </main>
</template>
