<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, CarFront, FileText, Printer, Wallet } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import { formatQty } from '@pos/shared';
import { INVOICE_STATUS, useInvoiceDetail, type InvoiceDetail, type InvoiceStatus } from './history.ts';
import { dateTime, methodLabel, vehicleLine } from './format.ts';
import { printBill } from '../../shared/print/print.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t } from '../../shared/i18n/index.ts';
import { useBackKey } from '../../shared/lib/shortcuts.ts';

/** One bill, read-only: lines, tax, payments and its trail of corrections. Nothing here edits the bill. */
const props = defineProps<{ id: string }>();
const router = useRouter();
const q = useInvoiceDetail(() => props.id);
const back = () => (window.history.length > 1 ? router.back() : void router.push('/history'));
useBackKey(back, 'sc.g.global');

function status(d: InvoiceDetail): InvoiceStatus {
  if (d.invoice.documentType === 'credit_note') return 'credit_note';
  if (!d.current) return 'credited';
  return d.paidPaise >= d.invoice.totalPaise ? 'paid' : d.paidPaise > 0 ? 'partial' : 'unpaid';
}
const related = (d: InvoiceDetail) => d.related.map((r) => ({
  ...r, label: r.documentType === 'credit_note' ? (r.originalInvoiceId === d.invoice.id ? t('hist.creditedBy') : t('hist.creditFor'))
    : r.replacesInvoiceId === d.invoice.id ? t('hist.replacedBy') : r.id === d.invoice.replacesInvoiceId ? t('hist.replaces') : t('hist.also'),
}));
const lineTotal = (l: { grossPaise: number }) => l.grossPaise;
const showTax = computed(() => (q.data.value?.invoice.cgstPaise ?? 0) + (q.data.value?.invoice.sgstPaise ?? 0) > 0);
const print = (d: InvoiceDetail) => printBill(d.invoice.id, d.order.table?.name).catch(() => toast(t('err.generic'), 'error'));
</script>

<template>
  <main class="page space-y-4">
    <button type="button" class="btn btn-ghost -ml-3 w-fit" @click="back"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('hist.back') }}</button>
    <AsyncState :icon="FileText" :q="q" :is-empty="() => false" :empty="t('hist.empty')">
      <template #default="{ data: d }">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="num text-2xl font-bold">{{ d.invoice.number }}</h1>
              <Chip :tone="INVOICE_STATUS[status(d)].tone">{{ t(INVOICE_STATUS[status(d)].label) }}</Chip>
            </div>
            <p class="text-ink-2">{{ dateTime(d.invoice.issuedAt) }}<template v-if="d.order.table"> · {{ d.order.table.name }}</template></p>
          </div>
          <div class="flex flex-wrap gap-2">
            <Btn v-if="d.current && d.balancePaise && d.balancePaise > 0" variant="primary" @click="router.push(`/order/${d.order.id}/pay`)"><Wallet class="size-5" aria-hidden="true" />{{ t('hist.collect') }}</Btn>
            <Btn @click="print(d)"><Printer class="size-5" aria-hidden="true" />{{ t('hist.print') }}</Btn>
          </div>
        </header>

        <p v-if="!d.current && d.invoice.documentType !== 'credit_note'" class="rounded-ctl bg-info-soft p-3 text-info" role="status">{{ t('hist.notCurrent') }}</p>
        <p v-else-if="d.invoice.documentType === 'credit_note'" class="rounded-ctl bg-info-soft p-3 text-info" role="status">{{ t('hist.isCreditNote') }}<template v-if="d.invoice.reason"> {{ d.invoice.reason }}</template></p>

        <div class="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <section class="card p-4" :aria-label="t('hist.items')">
            <h2 class="mb-2 font-semibold">{{ t('hist.items') }}</h2>
            <ul class="divide-y divide-line">
              <li v-for="(l, i) in d.invoice.lines" :key="i" class="flex items-start gap-3 py-2">
                <div class="min-w-0 flex-1">
                  <p class="font-medium">{{ l.name }}</p>
                  <p v-if="l.modifiers?.length" class="text-sm text-ink-2">{{ l.modifiers.map((m) => m.name).join(', ') }}</p>
                  <p class="num text-sm text-ink-2">{{ formatQty(l.qty) }} × <Money :paise="l.unitPricePaise" /> · HSN {{ l.hsnSac }} · GST {{ l.gstRateBps / 100 }}%</p>
                </div>
                <Money :paise="lineTotal(l)" class="font-semibold" />
              </li>
            </ul>
          </section>

          <div class="space-y-4">
            <section class="card space-y-1.5 p-4">
              <div class="flex justify-between"><span class="text-ink-2">{{ t('bill.subtotal') }}</span><Money :paise="d.invoice.grossPaise" /></div>
              <div v-if="d.invoice.discountPaise" class="flex justify-between"><span class="text-ink-2">{{ t('bill.discount') }}</span><Money :paise="-d.invoice.discountPaise" /></div>
              <div v-if="d.invoice.serviceChargePaise" class="flex justify-between"><span class="text-ink-2">{{ t('bill.service') }}</span><Money :paise="d.invoice.serviceChargePaise" /></div>
              <template v-if="showTax">
                <div class="flex justify-between"><span class="text-ink-2">CGST</span><Money :paise="d.invoice.cgstPaise" /></div>
                <div class="flex justify-between"><span class="text-ink-2">SGST</span><Money :paise="d.invoice.sgstPaise" /></div>
              </template>
              <div v-if="d.invoice.roundOffPaise" class="flex justify-between"><span class="text-ink-2">{{ t('bill.roundOff') }}</span><Money :paise="d.invoice.roundOffPaise" /></div>
              <div class="flex items-baseline justify-between border-t border-line pt-2 text-xl font-bold"><span>{{ t('bill.total') }}</span><Money :paise="d.invoice.totalPaise" /></div>
              <p v-if="d.invoice.pricesIncludeTax" class="text-sm text-ink-2">{{ t('bill.inclGst') }}</p>
              <template v-if="d.current">
                <div class="flex justify-between"><span class="text-ink-2">{{ t('bill.paid') }}</span><Money :paise="d.paidPaise" class="text-ok" /></div>
                <div v-if="d.balancePaise" class="flex justify-between font-semibold"><span>{{ t('bill.balance') }}</span><Money :paise="d.balancePaise" :class="d.balancePaise > 0 ? 'text-danger' : ''" /></div>
              </template>
            </section>

            <section v-if="showTax && d.invoice.taxBreakup?.slabs?.length" class="card p-4">
              <h2 class="mb-2 font-semibold">{{ t('hist.taxBreakup') }}</h2>
              <table class="w-full text-sm"><thead class="text-left text-ink-2"><tr><th class="py-1 font-medium">GST</th><th class="py-1 text-right font-medium">{{ t('hist.taxable') }}</th><th class="py-1 text-right font-medium">{{ t('bill.tax') }}</th></tr></thead>
                <tbody><tr v-for="s in d.invoice.taxBreakup.slabs" :key="s.rateBps" class="border-t border-line"><td class="num py-1">{{ s.rateBps / 100 }}%</td><td class="py-1 text-right"><Money :paise="s.taxablePaise" /></td><td class="py-1 text-right"><Money :paise="s.cgstPaise + s.sgstPaise" /></td></tr></tbody></table>
            </section>

            <section class="card space-y-2 p-4">
              <h2 class="font-semibold">{{ t('hist.customer') }}</h2>
              <template v-if="d.order.customer">
                <button type="button" class="block w-full text-left hover:underline" @click="router.push(`/customers/${d.order.customer.id}`)"><span class="font-medium">{{ d.order.customer.name }}</span><span v-if="d.order.customer.phone" class="num block text-sm text-ink-2">{{ d.order.customer.phone }}</span></button>
              </template>
              <p v-else class="text-ink-2">{{ d.invoice.customer?.name ?? t('cust.walkIn') }}</p>
              <p v-if="d.invoice.customer?.gstin" class="num text-sm text-ink-2">GSTIN {{ d.invoice.customer.gstin }}</p>
              <button v-if="d.job" type="button" class="flex w-full items-center gap-2 rounded-ctl bg-sunk p-2 text-left hover:bg-line" @click="router.push(`/history/jobs/${d.job.id}`)">
                <CarFront class="size-5 shrink-0 text-ink-2" aria-hidden="true" /><span class="min-w-0"><span class="num block font-medium">{{ vehicleLine(d.job) }}</span><span class="num block text-sm text-ink-2">{{ t('hist.job') }} #{{ d.job.jobNo }}</span></span>
              </button>
            </section>
          </div>
        </div>

        <section class="card p-4" :aria-label="t('hist.payments')">
          <h2 class="mb-2 font-semibold">{{ t('hist.payments') }}</h2>
          <ul v-if="d.order.payments.filter((p) => p.status === 'captured').length" class="divide-y divide-line">
            <li v-for="p in d.order.payments.filter((x) => x.status === 'captured')" :key="p.id" class="flex items-center gap-3 py-2">
              <span class="min-w-0 flex-1"><span class="font-medium">{{ methodLabel(p.method) }}</span><span class="block text-sm text-ink-2">{{ dateTime(p.createdAt) }}</span></span>
              <Chip v-if="p.kind === 'refund'" tone="danger">{{ t('hist.refund') }}</Chip>
              <Money :paise="p.kind === 'refund' ? -p.amountPaise : p.amountPaise" class="font-semibold" />
            </li>
          </ul>
          <p v-else class="text-ink-2">{{ t('hist.noPayments') }}</p>
        </section>

        <section v-if="d.related.length" class="card p-4" :aria-label="t('hist.related')">
          <h2 class="mb-2 font-semibold">{{ t('hist.related') }}</h2>
          <ul class="divide-y divide-line">
            <li v-for="r in related(d)" :key="r.id"><button type="button" class="flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-sunk" @click="router.push(`/history/invoices/${r.id}`)">
              <span class="min-w-0 flex-1"><span class="num font-medium">{{ r.number }}</span><span class="block text-sm text-ink-2">{{ r.label }} · {{ dateTime(r.issuedAt) }}<template v-if="r.reason"> · {{ r.reason }}</template></span></span>
              <Money :paise="r.totalPaise" class="font-semibold" />
            </button></li>
          </ul>
        </section>
      </template>
    </AsyncState>
  </main>
</template>
