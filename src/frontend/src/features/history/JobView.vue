<script setup lang="ts">
import { useRouter } from 'vue-router';
import { ArrowLeft, Check, ClipboardList, FileText, Phone, Wallet, Wrench } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import { formatQty } from '@pos/shared';
import { FLOW, metaOf, stepOf } from '../garage/garage.ts';
import { BILL_STATUS, isClosedJob, useJobDetail, type JobDetail } from './history.ts';
import { dateTime, methodLabel } from './format.ts';
import { t } from '../../shared/i18n/index.ts';
import { useBackKey } from '../../shared/lib/shortcuts.ts';

/** A job as it was: vehicle, owner, what was done, the bill and who paid. Read-only; the editable job card is for jobs still in the workshop. */
const props = defineProps<{ id: string }>();
const router = useRouter();
const q = useJobDetail(() => props.id);
const back = () => (window.history.length > 1 ? router.back() : void router.push('/history?tab=jobs'));
useBackKey(back, 'sc.g.global');

const items = (d: JobDetail) => d.order.items.filter((i) => i.status !== 'voided');
const done = (d: JobDetail, s: string) => (d.job.status === 'delivered' ? true : stepOf(d.job.status as never) >= stepOf(s as never));
</script>

<template>
  <main class="page space-y-4">
    <button type="button" class="btn btn-ghost -ml-3 w-fit" @click="back"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('hist.back') }}</button>
    <AsyncState :icon="ClipboardList" :q="q" :is-empty="() => false" :empty="t('hist.emptyJobs')">
      <template #default="{ data: d }">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex flex-wrap items-baseline gap-2"><h1 class="num text-2xl font-bold">{{ d.job.regNo }}</h1><span class="num text-ink-2">#{{ d.job.jobNo }}</span></div>
            <p class="text-ink-2">{{ [d.job.make, d.job.model].filter(Boolean).join(' ') }}<template v-if="d.job.odometerKm != null"> · <span class="num">{{ d.job.odometerKm.toLocaleString('en-IN') }} km</span></template></p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Chip :tone="metaOf(d.job.status as never).tone" :icon="metaOf(d.job.status as never).icon">{{ t(metaOf(d.job.status as never).label) }}</Chip>
            <Btn v-if="!isClosedJob(d.job.status)" variant="primary" @click="router.push(`/jobs/${d.job.id}`)"><Wrench class="size-5" aria-hidden="true" />{{ t('hist.openCard') }}</Btn>
          </div>
        </header>

        <section class="card space-y-3 p-4">
          <ol v-if="d.job.status !== 'cancelled'" class="flex flex-wrap gap-2" :aria-label="t('job.progress')">
            <li v-for="s in FLOW" :key="s.status"><Chip :tone="done(d, s.status) ? 'ok' : 'neutral'" :icon="done(d, s.status) ? Check : s.icon">{{ t(s.label) }}</Chip></li>
            <li v-if="d.job.status === 'delivered'"><Chip tone="ok" :icon="Check">{{ t('job.s.delivered') }}</Chip></li>
          </ol>
          <dl class="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
            <div><dt class="text-sm text-ink-2">{{ t('hist.owner') }}</dt><dd class="font-medium"><button v-if="d.job.customerId" type="button" class="hover:underline" @click="router.push(`/customers/${d.job.customerId}`)">{{ d.job.ownerName }}</button><template v-else>—</template>
              <a v-if="d.job.ownerPhone" :href="`tel:${d.job.ownerPhone}`" class="num ml-2 inline-flex items-center gap-1 text-sm text-accent-strong underline"><Phone class="size-4" aria-hidden="true" />{{ d.job.ownerPhone }}</a></dd></div>
            <div><dt class="text-sm text-ink-2">{{ t('hist.opened') }}</dt><dd>{{ dateTime(d.job.createdAt) }}</dd></div>
            <div><dt class="text-sm text-ink-2">{{ d.job.status === 'delivered' ? t('hist.delivered') : t('hist.updated') }}</dt><dd>{{ dateTime(d.job.updatedAt) }}</dd></div>
            <div v-if="d.job.promisedAt"><dt class="text-sm text-ink-2">{{ t('hist.promised') }}</dt><dd>{{ dateTime(d.job.promisedAt) }}</dd></div>
          </dl>
          <p v-if="d.job.complaint" class="rounded-ctl bg-sunk p-3 text-sm"><span class="mb-0.5 block text-ink-2">{{ t('job.complaint') }}</span>{{ d.job.complaint }}</p>
          <button type="button" class="btn btn-secondary w-fit" @click="router.push(`/vehicles/${d.job.vehicleId}`)">{{ t('hist.vehicleHistory') }}</button>
        </section>

        <div class="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <section class="card p-4" :aria-label="t('hist.items')">
            <h2 class="mb-2 font-semibold">{{ t('hist.workDone') }}</h2>
            <ul v-if="items(d).length" class="divide-y divide-line">
              <li v-for="i in items(d)" :key="i.id" class="flex items-start gap-3 py-2">
                <div class="min-w-0 flex-1"><p class="font-medium">{{ i.name }}</p>
                  <p class="num text-sm text-ink-2"><template v-if="i.kind === 'part' || i.kind === 'service'">{{ t(i.kind === 'part' ? 'svc.part' : 'svc.service') }} · </template>{{ formatQty(i.qty) }} {{ i.unit }} × <Money :paise="i.unitPricePaise" /></p></div>
                <Money :paise="Math.round(i.qty * (i.unitPricePaise + i.modifierTotalPaise))" class="font-semibold" />
              </li>
            </ul>
            <p v-else class="text-ink-2">{{ t('hist.noWork') }}</p>
          </section>

          <section class="card space-y-2 p-4">
            <h2 class="font-semibold">{{ t('hist.bill') }}</h2>
            <template v-if="d.job.invoiceId">
              <button type="button" class="flex w-full items-center gap-2 rounded-ctl bg-sunk p-2 text-left hover:bg-line" @click="router.push(`/history/invoices/${d.job.invoiceId}`)">
                <FileText class="size-5 shrink-0 text-ink-2" aria-hidden="true" /><span class="num min-w-0 flex-1 font-medium">{{ d.job.invoiceNumber }}</span><Chip :tone="BILL_STATUS[d.job.billStatus].tone">{{ t(BILL_STATUS[d.job.billStatus].label) }}</Chip>
              </button>
              <div class="flex justify-between"><span class="text-ink-2">{{ t('bill.total') }}</span><Money :paise="d.job.totalPaise ?? 0" class="font-bold" /></div>
              <div class="flex justify-between"><span class="text-ink-2">{{ t('bill.paid') }}</span><Money :paise="d.paidPaise" class="text-ok" /></div>
              <div v-if="d.balancePaise" class="flex justify-between font-semibold"><span>{{ t('bill.balance') }}</span><Money :paise="d.balancePaise" class="text-danger" /></div>
              <Btn v-if="d.balancePaise && d.balancePaise > 0" variant="primary" class="w-full" @click="router.push(`/order/${d.order.id}/pay`)"><Wallet class="size-5" aria-hidden="true" />{{ t('hist.collect') }}</Btn>
              <ul v-if="d.order.payments.some((p) => p.status === 'captured')" class="divide-y divide-line border-t border-line pt-1">
                <li v-for="p in d.order.payments.filter((x) => x.status === 'captured')" :key="p.id" class="flex items-center gap-2 py-1.5 text-sm"><span class="min-w-0 flex-1">{{ methodLabel(p.method) }} · {{ dateTime(p.createdAt) }}</span><Money :paise="p.kind === 'refund' ? -p.amountPaise : p.amountPaise" /></li>
              </ul>
            </template>
            <p v-else class="text-ink-2">{{ t('hist.notBilledYet') }}</p>
          </section>
        </div>
      </template>
    </AsyncState>
  </main>
</template>
