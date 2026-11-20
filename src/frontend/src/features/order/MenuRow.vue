<script setup lang="ts">
import { Plus, SlidersHorizontal } from 'lucide-vue-next';
import VegMark from '../../shared/ui/VegMark.vue';
import Money from '../../shared/ui/Money.vue';
import Stepper from '../../shared/ui/Stepper.vue';
import { localName, t } from '../../shared/i18n/index.ts';
import type { MenuItem, OrderItem } from '../../shared/api/types.ts';
import { hasChoices } from './model.ts';
import { qtyKey } from '../../shared/lib/keys.ts';

/** Row tap = add. A matching unsent line turns the trailing control into a stepper (fix a mistap without opening the ticket). */
const props = defineProps<{ item: MenuItem; count: number; plain?: OrderItem }>();
const emit = defineEmits<{ add: []; customise: []; qty: [n: number]; remove: [] }>();
// On a focused row: + adds one, - takes one off the unsent line (Enter/Space already add).
const less = () => { const q = props.plain!.qty; if (q > 1) emit('qty', q - 1); else emit('remove'); };
const key = (e: KeyboardEvent) => props.item.isAvailable && qtyKey(e, { plus: () => emit('add'), minus: props.plain ? less : undefined });
</script>

<template>
  <li class="card flex min-h-16 items-center gap-2 p-2 pl-3" :class="{ 'opacity-75': !item.isAvailable }">
    <button data-nav class="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left" :disabled="!item.isAvailable" @click="$emit('add')" @keydown="key">
      <VegMark :type="item.vegType" />
      <span class="min-w-0 flex-1">
        <span class="block font-medium leading-snug">{{ localName(item) }}</span>
        <span class="num text-sm text-ink-2"><Money :paise="item.basePricePaise" /></span>
        <span v-if="!item.isAvailable" class="ml-2 text-sm text-danger">{{ t('order.unavailable') }}</span>
        <span v-else-if="count && !plain" class="num ml-2 text-sm font-semibold text-accent-strong">×{{ count }}</span>
      </span>
    </button>
    <button v-if="hasChoices(item) && item.isAvailable" class="btn btn-ghost !px-3" :title="t('order.customise')" :aria-label="t('order.customise')" @click="$emit('customise')"><SlidersHorizontal class="size-5" aria-hidden="true" /></button>
    <Stepper v-if="plain" :model-value="plain.qty" @update:model-value="$emit('qty', $event)" @remove="$emit('remove')" />
    <button v-else-if="item.isAvailable" type="button" class="btn btn-primary !min-h-11 !px-3" :aria-label="`${t('order.add')}: ${localName(item)}`" @click="$emit('add')"><Plus class="size-5" aria-hidden="true" /></button>
  </li>
</template>
