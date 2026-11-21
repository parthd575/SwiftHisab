<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, ClipboardCheck, PackageCheck, Pencil, Phone, SendHorizontal, Wallet, XCircle } from 'lucide-vue-next';
import { formatQty, roleAtLeast } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import OrderSheet from './OrderSheet.vue';
import PaySheet from './PaySheet.vue';
import ReceiveSheet from './ReceiveSheet.vue';
import { PO_STATUS, usePayVendor, usePoAction, usePurchaseOrder, useReceive, useSavePo } from './purchasing.ts';
import { telLink, useVendors } from './vendors.ts';
import { dateOnly, dateTime } from '../history/format.ts';
import { role } from '../../shared/lib/session.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t } from '../../shared/i18n/index.ts';
import { useBackKey } from '../../shared/lib/shortcuts.ts';

/** One order to a vendor: what was asked for, what has arrived, the vendor's bills and what is still to pay. */
const props = defineProps<{ id: string }>();
const router = useRouter();
const q = usePurchaseOrder(() => props.id);
const vendors = useVendors();
const canEdit = computed(() => !!role() && roleAtLeast(role()!, 'manager'));
const save = useSavePo(), place = usePoAction('place'), cancel = usePoAction('cancel'), close = usePoAction('close'), receive = useReceive(), pay = usePayVendor();
const editing = ref(false), receiving = ref(false), paying = ref<{ id: string; billNo: string | null; due: number } | null>(null), confirming = ref<'cancel' | 'close' | null>(null);
const back = () => (window.history.length > 1 ? router.back() : void router.push('/vendors'));
useBackKey(back, 'sc.g.global');

const done = (msg: string, after?: () => void) => ({ onSuccess: () => { toast(t(msg as never)); after?.(); } });
const onSave = (body: { expectedOn: string | null; note: string | null; lines: { itemId: string; qty: number; unitCostPaise: number }[]; place: boolean }) =>
  save.mutate({ id: props.id, body: { expectedOn: body.expectedOn, note: body.note, lines: body.lines } }, { onSuccess: () => { if (body.place) place.mutate(props.id, done('po.placed', () => { editing.value = false; })); else { toast(t('mg.saved')); editing.value = false; } } });
const onReceive = (body: object) => receive.mutate(body, done('po.receivedOk', () => { receiving.value = false; }));
const onPay = (body: object) => pay.mutate({ vendorId: q.data.value!.vendorId, body }, done('po.paidOk', () => { paying.value = null; }));
const doConfirm = () => { const k = confirming.value; confirming.value = null; (k === 'cancel' ? cancel : close).mutate(props.id, done(k === 'cancel' ? 'po.cancelledOk' : 'po.closedOk')); };
const pct = (d: { lines: { qty: number; receivedQty: number }[] }) => { const o = d.lines.reduce((a, l) => a + l.qty, 0); return o ? Math.round((d.lines.reduce((a, l) => a + Math.min(l.receivedQty, l.qty), 0) / o) * 100) : 0; };
</script>

<template>
  <main class="page space-y-4">
    <button type="button" class="btn btn-ghost -ml-3 w-fit" @click="back"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('nav.vendors') }}</button>
    <AsyncState :icon="ClipboardCheck" :q="q" :is-empty="() => false" :empty="t('po.none')">
      <template #default="{ data: d }">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2"><h1 class="num text-2xl font-bold">{{ t('po.title', { n: d.poNo }) }}</h1><Chip :tone="PO_STATUS[d.status].tone">{{ t(PO_STATUS[d.status].label) }}</Chip></div>
            <p class="flex flex-wrap items-center gap-x-3 text-ink-2"><button type="button" class="font-medium text-ink hover:underline" @click="router.push(`/vendors/${d.vendorId}`)">{{ d.vendorName }}</button>
              <a v-if="d.vendorPhone" :href="telLink(d.vendorPhone)" class="num inline-flex items-center gap-1 text-accent-strong underline"><Phone class="size-4" aria-hidden="true" />{{ d.vendorPhone }}</a></p>
            <p class="text-sm text-ink-2">{{ t('po.created') }} {{ dateOnly(d.createdAt) }}<template v-if="d.expectedOn"> · {{ t('po.expected') }} {{ dateOnly(d.expectedOn) }}</template><template v-if="d.closedAt"> · {{ t('po.closed') }} {{ dateOnly(d.closedAt) }}</template></p>
          </div>
          <div v-if="canEdit" class="flex flex-wrap gap-2">
            <Btn v-if="d.status === 'draft'" @click="editing = true"><Pencil class="size-5" aria-hidden="true" />{{ t('common.edit') }}</Btn>
            <Btn v-if="d.status === 'draft'" variant="primary" :loading="place.isPending.value" @click="place.mutate(d.id, done('po.placed'))"><SendHorizontal class="size-5" aria-hidden="true" />{{ t('po.place') }}</Btn>
            <Btn v-if="d.status === 'ordered' || d.status === 'partial'" variant="primary" @click="receiving = true"><PackageCheck class="size-5" aria-hidden="true" />{{ t('po.receive') }}</Btn>
          </div>
        </header>
        <p v-if="d.note" class="rounded-ctl bg-sunk p-3 text-sm">{{ d.note }}</p>

        <section class="card p-4" :aria-label="t('po.lines')">
          <div class="mb-2 flex items-baseline justify-between"><h2 class="font-semibold">{{ t('po.lines') }}</h2><span v-if="d.status !== 'draft'" class="num text-sm text-ink-2">{{ pct(d) }}% {{ t('po.arrived') }}</span></div>
          <div v-if="d.status !== 'draft'" class="mb-3 h-1.5 overflow-hidden rounded-full bg-sunk" role="progressbar" :aria-valuenow="pct(d)" aria-valuemin="0" aria-valuemax="100"><div class="h-full rounded-full bg-ok transition-[width] duration-500" :style="{ width: `${pct(d)}%` }" /></div>
          <ul class="divide-y divide-line">
            <li v-for="l in d.lines" :key="l.id" class="flex items-center gap-3 py-2">
              <div class="min-w-0 flex-1"><p class="font-medium">{{ l.name }}</p><p class="num text-sm text-ink-2">{{ formatQty(l.qty) }} {{ l.unit }} × <Money :paise="l.unitCostPaise" /><template v-if="d.status !== 'draft'"> · {{ t('po.got') }} {{ formatQty(l.receivedQty) }}</template></p></div>
              <Money :paise="Math.round(l.qty * l.unitCostPaise)" class="font-semibold" />
            </li>
          </ul>
          <div class="mt-2 flex justify-between border-t border-line pt-2 text-lg font-bold"><span>{{ t('po.total') }}</span><Money :paise="d.orderedPaise" /></div>
        </section>

        <section v-if="d.receipts.length" class="card p-4" :aria-label="t('po.bills')">
          <h2 class="mb-2 font-semibold">{{ t('po.bills') }}</h2>
          <ul class="divide-y divide-line">
            <li v-for="r in d.receipts" :key="r.id" class="space-y-1 py-2">
              <div class="flex items-center gap-3">
                <div class="min-w-0 flex-1"><p class="font-medium">{{ r.billNo ? t('po.billOf', { no: r.billNo }) : t('po.receipt') }}</p><p class="text-sm text-ink-2">{{ dateTime(r.receivedAt) }}</p></div>
                <div class="text-right"><Money :paise="r.amountPaise" class="font-semibold" /><Chip :tone="r.paidPaise >= r.amountPaise ? 'ok' : r.paidPaise > 0 ? 'accent' : 'danger'">{{ r.paidPaise >= r.amountPaise ? t('hist.s.paid') : r.paidPaise > 0 ? t('hist.s.partial') : t('hist.s.unpaid') }}</Chip></div>
              </div>
              <p class="text-sm text-ink-2">{{ r.lines.map((x) => `${x.name} ${formatQty(x.qty)} ${x.unit}`).join(', ') }}</p>
              <Btn v-if="canEdit && r.paidPaise < r.amountPaise" @click="paying = { id: r.id, billNo: r.billNo, due: r.amountPaise - r.paidPaise }"><Wallet class="size-5" aria-hidden="true" />{{ t('po.payBill') }} · <Money :paise="r.amountPaise - r.paidPaise" /></Btn>
            </li>
          </ul>
        </section>

        <div v-if="canEdit && (d.status === 'draft' || d.status === 'ordered' || d.status === 'partial')" class="flex flex-wrap gap-2">
          <Btn v-if="d.status !== 'partial'" variant="ghost" class="text-danger" @click="confirming = 'cancel'"><XCircle class="size-5" aria-hidden="true" />{{ t('po.cancel') }}</Btn>
          <Btn v-else variant="ghost" @click="confirming = 'close'"><XCircle class="size-5" aria-hidden="true" />{{ t('po.closeShort') }}</Btn>
        </div>
        <div v-if="confirming" class="card flex flex-wrap items-center justify-between gap-3 border-danger p-3" role="alert">
          <p>{{ t(confirming === 'cancel' ? 'po.cancelAsk' : 'po.closeAsk') }}</p>
          <div class="flex gap-2"><Btn @click="confirming = null">{{ t('common.cancel') }}</Btn><Btn variant="danger" @click="doConfirm">{{ t('common.confirm') }}</Btn></div>
        </div>

        <OrderSheet :open="editing" :vendors="vendors.data.value ?? []" :po="d" :busy="save.isPending.value || place.isPending.value" @close="editing = false" @save="onSave" />
        <ReceiveSheet :open="receiving" :po="d" :busy="receive.isPending.value" @close="receiving = false" @save="onReceive" />
        <PaySheet :open="!!paying" :vendor-name="d.vendorName" :due-paise="paying?.due ?? 0" :bill="paying" :busy="pay.isPending.value" @close="paying = null" @save="onPay" />
      </template>
    </AsyncState>
  </main>
</template>
