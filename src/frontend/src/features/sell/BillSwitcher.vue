<script setup lang="ts">
import { computed, ref } from 'vue';
import { Check, ChevronDown, Plus, ReceiptText, X } from 'lucide-vue-next';
import { formatMoney } from '@pos/shared';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import ConfirmSheet from '../../shared/ui/ConfirmSheet.vue';
import Money from '../../shared/ui/Money.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import PayPanel from '../billing/PayPanel.vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath } from '../../shared/api/query.ts';
import { vRoving } from '../../shared/lib/roving.ts';
import { t } from '../../shared/i18n/index.ts';
import type { HeldBill } from './bills.ts';

/** The held bills: a quiet bar showing the one on screen, opening a list with enough about each (amount, customer, time, state) to pick the right one. */
const props = defineProps<{ bills: HeldBill[]; current: string; canHold: boolean; timezone?: string }>();
const emit = defineEmits<{ switch: [id: string]; hold: [] }>();

const open = ref(false);
const index = computed(() => Math.max(0, props.bills.findIndex((b) => b.id === props.current)));
const total = computed(() => props.bills.reduce((sum, b) => sum + b.subtotalPaise, 0));
// Time alone for a bill opened today; an older one also says which day, so a forgotten bill stands out.
const time = (iso?: string) => {
  if (!iso) return '';
  const at = new Date(iso), tz = props.timezone, day = new Intl.DateTimeFormat('en-CA', { timeZone: tz });
  const date = day.format(at) === day.format(Date.now()) ? {} : { day: 'numeric', month: 'short' } as const;
  return new Intl.DateTimeFormat('en-IN', { ...date, hour: 'numeric', minute: '2-digit', timeZone: tz }).format(at);
};
const about = (b: HeldBill) => [b.customerName, time(b.openedAt)].filter(Boolean).join(' · ');
const pick = (id: string) => { open.value = false; if (id !== props.current) emit('switch', id); };
const hold = () => { open.value = false; emit('hold'); };

// Closing a bill from the list: an issued one is paid or cancelled, one that was never issued is discarded.
const closing = ref<(HeldBill & { n: number }) | null>(null);
const discard = useAction((id: string, key) => api('POST', outletPath(`/orders/${id}/cancel`), { key, body: { reason: 'Held bill discarded' } }),
  { invalidate: () => [outletKey('orders')], onSuccess: () => { closing.value = null; } });
</script>

<template>
  <button type="button" class="flex min-h-12 w-full items-center gap-2 rounded-ctl bg-sunk px-3 text-left text-ink transition hover:bg-line active:scale-[.99]"
    aria-haspopup="dialog" :aria-expanded="open" @click="open = true">
    <ReceiptText class="size-5 shrink-0 text-accent-strong" aria-hidden="true" />
    <span class="sr-only">{{ t('sell.bills') }}: </span>
    <span class="truncate font-semibold">{{ t('sell.billN', { n: index + 1 }) }}</span>
    <span v-if="bills[index]?.subtotalPaise" class="num shrink-0 text-ink-2">{{ formatMoney(bills[index]!.subtotalPaise) }}</span>
    <span class="ml-auto shrink-0 rounded-ctl bg-surface px-2 py-0.5 text-xs font-semibold text-ink-2">{{ t('sell.billCount', { n: bills.length }) }}</span>
    <ChevronDown class="size-5 shrink-0 text-ink-2 transition-transform" :class="{ 'rotate-180': open }" aria-hidden="true" />
  </button>

  <Sheet :open="open" :title="t('sell.bills')" @close="open = false">
    <p class="-mt-2 mb-3 text-sm text-ink-2">{{ t('sell.billCount', { n: bills.length }) }} · <Money :paise="total" class="font-semibold text-ink" /></p>
    <ul v-roving="'[data-nav]'" class="space-y-2">
      <li v-for="(b, n) in bills" :key="b.id" class="flex items-center rounded-card border transition" :class="b.id === current ? 'border-accent-strong bg-accent-soft' : 'border-line bg-surface hover:bg-sunk'">
        <button type="button" data-nav class="flex min-h-16 min-w-0 flex-1 items-center gap-3 p-3 text-left active:scale-[.99]"
          :aria-current="b.id === current || undefined" :autofocus="b.id === current || undefined" @click="pick(b.id)">
          <span class="num grid size-10 shrink-0 place-items-center rounded-ctl font-bold" :class="b.id === current ? 'bg-accent text-accent-ink' : 'bg-sunk text-ink-2'" aria-hidden="true">
            <Check v-if="b.id === current" class="size-5" /><template v-else>{{ n + 1 }}</template>
          </span>
          <span class="min-w-0 flex-1 leading-snug">
            <span class="block truncate font-semibold">{{ t('sell.billN', { n: n + 1 }) }}</span>
            <span v-if="about(b)" class="num line-clamp-2 text-sm text-ink-2">{{ about(b) }}</span>
          </span>
          <span class="flex shrink-0 flex-col items-end gap-1">
            <Money :paise="b.subtotalPaise" class="text-lg font-bold" :class="{ 'text-ink-2': !b.subtotalPaise }" />
            <Chip v-if="b.status === 'billed'" tone="info">{{ t('oo.billed') }}</Chip>
          </span>
        </button>
        <button v-if="b.subtotalPaise" type="button" class="mr-2 grid size-11 shrink-0 place-items-center rounded-ctl text-ink-2 hover:bg-danger-soft hover:text-danger" :aria-label="`${t('sell.closeBill')}: ${t('sell.billN', { n: n + 1 })}`" :title="t('sell.closeBill')" @click="closing = { ...b, n: n + 1 }"><X class="size-5" aria-hidden="true" /></button>
      </li>
    </ul>
    <div class="sticky bottom-0 -mx-4 mt-3 border-t border-line bg-surface px-4 pt-3 pb-1">
      <Btn variant="primary" class="w-full" :disabled="!canHold" @click="hold"><Plus class="size-5" aria-hidden="true" />{{ t('sell.hold') }}</Btn>
    </div>
  </Sheet>
  <Sheet :open="closing?.status === 'billed'" :title="`${t('sell.closeBill')}: ${t('sell.billN', { n: closing?.n ?? 0 })}`" @close="closing = null">
    <PayPanel v-if="closing" :id="closing.id" @next="closing = null" />
  </Sheet>
  <ConfirmSheet :open="closing?.status === 'open'" :title="t('sell.discardAsk', { n: closing?.n ?? 0 })" :message="t('sell.discardBody')" :confirm-label="t('sell.discardYes')" :busy="discard.isPending.value" @close="closing = null" @confirm="closing && discard.mutate(closing.id)" />
</template>
