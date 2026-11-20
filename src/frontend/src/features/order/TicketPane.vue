<script setup lang="ts">
import { computed } from 'vue';
import { ChefHat, DoorClosed, Receipt, ShoppingBasket } from 'lucide-vue-next';
import TicketLine from './TicketLine.vue';
import Btn from '../../shared/ui/Btn.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import { vRoving } from '../../shared/lib/roving.ts';
import Money from '../../shared/ui/Money.vue';
import { t } from '../../shared/i18n/index.ts';
import type { Order, OrderItem } from '../../shared/api/types.ts';

const props = defineProps<{ order: Order; totalPaise: number; firing: boolean; subtotalPaise?: number; taxPaise?: number; inclusive?: boolean }>();
defineEmits<{ qty: [l: OrderItem, n: number]; remove: [l: OrderItem]; void: [l: OrderItem]; send: []; bill: []; cancel: []; closeTable: [] }>();
const unsent = computed(() => props.order.items.filter((i) => i.status === 'pending'));
const sent = computed(() => props.order.items.filter((i) => i.status === 'fired'));
const frozen = computed(() => props.order.status !== 'open');
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div v-roving="'[data-nav]'" data-ticket class="min-h-0 flex-1 overflow-y-auto px-1">
      <div v-if="!unsent.length && !sent.length" class="flex flex-col items-center gap-2 py-12 text-center text-ink-2">
        <ShoppingBasket class="size-10 text-accent" aria-hidden="true" />
        <p class="font-medium text-ink">{{ t('order.empty') }}</p>
        <p class="hidden text-sm lg:block">{{ t('order.emptyHint') }}</p>
        <!-- Nothing was ordered: let staff free a table they opened by mistake or that walked out. -->
        <Btn v-if="order.tableId && !frozen && !order.items.some((i) => i.status !== 'voided')" class="mt-3" @click="$emit('closeTable')"><DoorClosed class="size-5" aria-hidden="true" />{{ t('tbl.close') }}</Btn>
      </div>
      <template v-if="unsent.length">
        <h3 class="mt-1 text-sm font-semibold uppercase tracking-wide text-accent-strong">{{ t('order.notSent') }}</h3>
        <TransitionGroup tag="ul" name="line" class="divide-y divide-line">
          <TicketLine v-for="l in unsent" :key="l.id" :line="l" :locked="false" @qty="(n) => $emit('qty', l, n)" @remove="$emit('remove', l)" />
        </TransitionGroup>
      </template>
      <template v-if="sent.length">
        <h3 class="mt-3 text-sm font-semibold uppercase tracking-wide text-ink-2">{{ t('order.sent') }}</h3>
        <ul class="divide-y divide-line">
          <TicketLine v-for="l in sent" :key="l.id" :line="l" locked :frozen="frozen" @void="$emit('void', l)" />
        </ul>
      </template>
    </div>
    <div class="space-y-2 border-t border-line pt-3">
      <dl v-if="taxPaise && (unsent.length || sent.length)" class="space-y-0.5 text-sm text-ink-2">
        <div v-if="!inclusive" class="flex justify-between"><dt>{{ t('bill.subtotal') }}</dt><dd><Money :paise="subtotalPaise ?? 0" /></dd></div>
        <div class="flex justify-between"><dt>{{ inclusive ? t('bill.inclGst') : t('bill.tax') }}</dt><dd><Money :paise="taxPaise" /></dd></div>
      </dl>
      <div class="flex items-baseline justify-between text-lg"><span class="font-semibold">{{ t('bill.total') }}</span><span class="text-2xl font-bold"><Money :paise="totalPaise" /></span></div>
      <div v-if="!frozen" class="grid grid-cols-[3fr_2fr] gap-2">
        <Btn lg :variant="unsent.length ? 'primary' : 'secondary'" class="whitespace-nowrap !px-3" :disabled="!unsent.length" :loading="firing" @click="$emit('send')"><ChefHat class="size-5 shrink-0" aria-hidden="true" />{{ t('order.send') }}<span v-if="unsent.length" class="num">({{ unsent.length }})</span><Kbd keys="alt+enter" /></Btn>
        <Btn :variant="unsent.length ? 'secondary' : 'primary'" lg :disabled="!unsent.length && !sent.length" @click="$emit('bill')"><Receipt class="size-5" aria-hidden="true" />{{ t('order.bill') }}<Kbd keys="alt+b" /></Btn>
      </div>
      <Btn v-if="!frozen && (unsent.length || sent.length)" variant="ghost" class="w-full text-danger" @click="$emit('cancel')">Cancel order</Btn>
    </div>
  </div>
</template>

<style scoped>
.line-enter-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.line-enter-from { opacity: 0; transform: translateX(14px); }
.line-leave-active { transition: opacity 0.15s ease; position: absolute; width: 100%; }
.line-leave-to { opacity: 0; }
.line-move { transition: transform 0.2s ease; }
@media (prefers-reduced-motion: reduce) { .line-enter-active, .line-leave-active, .line-move { transition: none; } }
</style>
