<script setup lang="ts">
import { useRouter } from 'vue-router';
import Chip from '../../shared/ui/Chip.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import { INVOICE_STATUS, type InvoiceRow } from './history.ts';
import { dateTime, methodLabel, vehicleLine } from './format.ts';
import { t } from '../../shared/i18n/index.ts';

/** One bill in a list (History, a customer's bills, a vehicle's bills). Opens the read-only bill. */
defineProps<{ r: InvoiceRow; hideCustomer?: boolean }>();
const router = useRouter();
</script>

<template>
  <ListRow @open="router.push(`/history/invoices/${r.id}`)">
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-2"><span class="num font-semibold">{{ r.number }}</span><Chip :tone="INVOICE_STATUS[r.status].tone">{{ t(INVOICE_STATUS[r.status].label) }}</Chip></span>
      <span class="block truncate text-sm text-ink-2">{{ dateTime(r.issuedAt) }}<template v-if="!hideCustomer"> · {{ r.customerName ?? t('cust.walkIn') }}</template><template v-if="r.regNo"> · {{ vehicleLine(r) }}</template></span>
      <span v-if="r.methods.length" class="block truncate text-sm text-ink-2">{{ r.methods.map(methodLabel).join(', ') }}</span>
    </span>
    <span class="text-right">
      <Money :paise="r.totalPaise" class="block text-lg font-bold" :class="r.status === 'credited' || r.status === 'credit_note' ? 'text-ink-2 line-through' : ''" />
      <span v-if="r.status === 'partial'" class="num block text-sm text-accent-strong">{{ t('bill.balance') }} <Money :paise="r.totalPaise - r.paidPaise" /></span>
    </span>
  </ListRow>
</template>
