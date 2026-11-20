<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next';
import { formatQty, isDecimalUnit } from '@pos/shared';
import Money from '../../shared/ui/Money.vue';
import Stepper from '../../shared/ui/Stepper.vue';
import type { OrderItem } from '../../shared/api/types.ts';
import { qtyKey } from '../../shared/lib/keys.ts';
import { t } from '../../shared/i18n/index.ts';

/** One line of a counter bill. Counted items get a stepper; weighed items open the quantity box (you cannot "+1" a kilo of rice). */
const props = defineProps<{ line: OrderItem; locked?: boolean }>();
const emit = defineEmits<{ qty: [n: number]; edit: []; remove: [] }>();
const measured = () => isDecimalUnit(props.line.unit);
const key = (e: KeyboardEvent) => !props.locked && e.target === e.currentTarget && qtyKey(e, {
  plus: () => (measured() ? emit('edit') : emit('qty', props.line.qty + 1)),
  minus: () => (measured() ? emit('edit') : props.line.qty > 1 ? emit('qty', props.line.qty - 1) : emit('remove')),
  del: () => emit('remove'),
});
</script>

<template>
  <li class="flex items-center gap-2 py-2" tabindex="0" data-nav @keydown="key">
    <div class="min-w-0 flex-1">
      <p class="truncate font-medium">{{ line.name }}</p>
      <p class="num text-sm text-ink-2">{{ formatQty(line.qty) }} {{ line.unit }} × <Money :paise="line.unitPricePaise" /></p>
    </div>
    <Money :paise="Math.round(line.qty * (line.unitPricePaise + line.modifierTotalPaise))" class="font-semibold" />
    <template v-if="!locked">
      <button v-if="measured()" class="btn btn-secondary !min-h-11 !px-3 num" :aria-label="`${t('sell.qty')}: ${line.name}`" @click="emit('edit')">{{ formatQty(line.qty) }}</button>
      <Stepper v-else :model-value="line.qty" @update:model-value="emit('qty', $event)" @remove="emit('remove')" />
      <button v-if="measured()" class="btn btn-ghost !min-h-11 !px-2.5" :aria-label="t('common.remove')" @click="emit('remove')"><Trash2 class="size-5 text-danger" aria-hidden="true" /></button>
    </template>
  </li>
</template>
