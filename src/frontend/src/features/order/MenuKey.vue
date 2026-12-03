<script setup lang="ts">
import { Minus, SlidersHorizontal } from 'lucide-vue-next';
import ItemKey from '../../shared/ui/ItemKey.vue';
import VegMark from '../../shared/ui/VegMark.vue';
import { localName, t } from '../../shared/i18n/index.ts';
import type { MenuItem, OrderItem } from '../../shared/api/types.ts';
import { hasChoices } from './model.ts';
import { pictogram } from '../../shared/lib/pictogram.ts';
import { qtyKey } from '../../shared/lib/keys.ts';

/** Tap = add one. With an unsent line for the plain dish, a minus appears to fix a mistap without opening the bill. */
const props = defineProps<{ item: MenuItem; count: number; plain?: OrderItem; hue?: number; category?: string }>();
const emit = defineEmits<{ add: []; customise: []; qty: [n: number]; remove: [] }>();
// On a focused key: + adds one, - takes one off the unsent line (Enter/Space already add).
const less = () => { const q = props.plain!.qty; if (q > 1) emit('qty', q - 1); else emit('remove'); };
const key = (e: KeyboardEvent) => props.item.isAvailable && qtyKey(e, { plus: () => emit('add'), minus: props.plain ? less : undefined });
</script>

<template>
  <ItemKey :name="localName(item)" :icon="pictogram(item.name, category, item.kind)" :paise="item.basePricePaise" :hue="hue" :count="count" :disabled="!item.isAvailable" @press="$emit('add')" @keydown="key">
    <template #mark><VegMark :type="item.vegType" class="rounded-sm bg-surface" /></template>
    <template #note><span v-if="!item.isAvailable" class="text-sm font-semibold text-danger">{{ t('order.unavailable') }}</span></template>
    <template v-if="item.isAvailable && (hasChoices(item) || plain)" #actions>
      <button v-if="hasChoices(item)" type="button" class="btn !min-h-11 !min-w-10 !px-0 text-ink-2" :title="t('order.customise')" :aria-label="`${t('order.customise')}: ${localName(item)}`" @click="$emit('customise')"><SlidersHorizontal class="size-5" aria-hidden="true" /></button>
      <button v-if="plain" type="button" class="btn !min-h-11 !min-w-10 !px-0" :aria-label="`${t('common.remove')}: ${localName(item)}`" @click="less"><Minus class="size-6" aria-hidden="true" /></button>
    </template>
  </ItemKey>
</template>
