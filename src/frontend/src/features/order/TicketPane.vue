<script setup lang="ts">
import { computed } from 'vue';
import { ChefHat, DoorClosed, Receipt, ShoppingBasket } from 'lucide-vue-next';
import TicketLine from './TicketLine.vue';
import Btn from '../../shared/ui/Btn.vue';
import { vRoving } from '../../shared/lib/roving.ts';
import Money from '../../shared/ui/Money.vue';
import { t } from '../../shared/i18n/index.ts';
import type { Order, OrderItem } from '../../shared/api/types.ts';

const props = defineProps<{ order: Order; totalPaise: number; firing: boolean; subtotalPaise?: number; taxPaise?: number; inclusive?: boolean }>();
defineEmits<{ qty: [l: OrderItem, n: number]; remove: [l: OrderItem]; void: [l: OrderItem]; send: []; bill: []; cancel: []; closeTable: []; collect: [] }>();
const unsent = computed(() => props.order.items.filter((i) => i.status === 'pending'));
const sent = computed(() => props.order.items.filter((i) => i.status === 'fired'));
const frozen = computed(() => props.order.status !== 'open');
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div v-roving="'[data-nav]'" data-ticket class="min-h-0 flex-1 overflow-y-auto px-1">
      <div v-if="!unsent.length && !sent.length" class="flex flex-col items-center gap-2 py-12 text-center text-ink-2">
        <ShoppingBasket class="size-10 text-accent-strong" aria-hidden="true" />
        <p class="font-medium text-ink">{{ t('order.empty') }}</p>
        <p class="hidden text-sm lg:block">{{ t('order.emptyHint') }}</p>
        <!-- Nothing was ordered: let staff free a table they opened by mistake or that walked out. -->
        <Btn v-if="order.tableId && !frozen && !order.items.some((i) => i.status !== 'voided')" class="mt-3" @click="$emit('closeTable')"><DoorClosed class="size-5" aria-hidden="true" />{{ t('tbl.close') }}</Btn>
      </div>
      <template v-if="unsent.length">
        <h3 class="mt-1 font-semibold text-accent-strong">{{ t('order.notSent') }}</h3>
        <TransitionGroup tag="ul" name="line" class="relative divide-y divide-line">
          <TicketLine v-for="l in unsent" :key="l.id" :line="l" :locked="false" @qty="(n) => $emit('qty', l, n)" @remove="$emit('remove', l)" />
        </TransitionGroup>
      </template>
      <template v-if="sent.length">
        <h3 class="mt-3 font-semibold text-ink-2">{{ t('order.sent') }}</h3>
        <ul class="divide-y divide-line">
          <TicketLine v-for="l in sent" :key="l.id" :line="l" locked :frozen="frozen" @void="$emit('void', l)" />
        </ul>
      </template>
    </div>
    <!-- These keys never move: send, then bill and cancel. Only the one to press next is lit. -->
    <div class="tear sticky bottom-0 space-y-2 bg-surface [--bite:1rem] pb-1 pt-3">
      <dl v-if="taxPaise && (unsent.length || sent.length)" class="space-y-0.5 text-sm text-ink-2">
        <div v-if="!inclusive" class="flex justify-between"><dt>{{ t('bill.subtotal') }}</dt><dd><Money :paise="subtotalPaise ?? 0" /></dd></div>
        <div class="flex justify-between"><dt>{{ inclusive ? t('bill.inclGst') : t('bill.tax') }}</dt><dd><Money :paise="taxPaise" /></dd></div>
      </dl>
      <p class="flex items-baseline justify-between gap-3"><span class="text-lg font-semibold">{{ t('bill.total') }}</span><Money :paise="totalPaise" class="font-display text-4xl font-bold tracking-tight" /></p>
      <template v-if="!frozen">
        <Btn lg :variant="unsent.length ? 'primary' : 'secondary'" class="!min-h-16 w-full" :disabled="!unsent.length" :loading="firing" @click="$emit('send')"><ChefHat class="size-6 shrink-0" aria-hidden="true" />{{ t('order.send') }}<span v-if="unsent.length" class="num">({{ unsent.length }})</span></Btn>
        <div class="grid grid-cols-2 gap-2">
          <Btn :variant="!unsent.length && sent.length ? 'primary' : 'secondary'" class="!min-h-14" :disabled="!unsent.length && !sent.length" @click="$emit('bill')"><Receipt class="size-5" aria-hidden="true" />{{ t('order.bill') }}</Btn>
          <Btn variant="ghost" class="!min-h-14 text-danger" :disabled="!unsent.length && !sent.length" @click="$emit('cancel')">{{ t('order.cancel') }}</Btn>
        </div>
      </template>
      <Btn v-else-if="order.status === 'billed'" variant="pay" lg class="!min-h-16 w-full" @click="$emit('collect')">{{ t('pay.title') }}</Btn>
    </div>
  </div>
</template>
