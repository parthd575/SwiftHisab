<script setup lang="ts">
import { Lock, Trash2 } from 'lucide-vue-next';
import VegMark from '../../shared/ui/VegMark.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import Stepper from '../../shared/ui/Stepper.vue';
import { t } from '../../shared/i18n/index.ts';
import { qtyKey } from '../../shared/lib/keys.ts';
import type { OrderItem } from '../../shared/api/types.ts';

/** Unsent lines are editable; sent lines are locked and can only be voided through the approval flow. */
const props = defineProps<{ line: OrderItem; locked: boolean; frozen?: boolean }>();
const emit = defineEmits<{ qty: [n: number]; remove: []; void: [] }>();
// Focus the line itself, then + / - change the quantity and Delete removes it (unsent lines only; sent lines go through approval).
const key = (e: KeyboardEvent) => !props.locked && e.target === e.currentTarget && qtyKey(e, {
  plus: () => emit('qty', props.line.qty + 1), minus: () => (props.line.qty > 1 ? emit('qty', props.line.qty - 1) : emit('remove')), del: () => emit('remove'),
});
const isJain = (m: { kind: string; name: string }) => m.kind === 'dietary' || /jain/i.test(m.name);
</script>

<template>
  <li data-nav tabindex="-1" class="flex items-start gap-3 py-3" @keydown="key">
    <VegMark :type="line.vegType" class="mt-1" />
    <div class="min-w-0 flex-1">
      <p class="font-medium">{{ locked ? `${line.qty} × ` : '' }}{{ line.name }}</p>
      <div v-if="line.modifiers.length || line.note" class="mt-1 flex flex-wrap items-center gap-1">
        <Chip v-for="m in line.modifiers" :key="m.id" :tone="isJain(m) ? 'ok' : 'neutral'">{{ m.name }}</Chip>
        <span v-if="line.note" class="text-sm text-ink-2">“{{ line.note }}”</span>
      </div>
    </div>
    <div class="flex flex-col items-end gap-1">
      <Money :paise="(line.unitPricePaise + line.modifierTotalPaise) * line.qty" class="font-semibold" />
      <div v-if="!locked" class="flex items-center gap-1">
        <button class="btn btn-ghost !min-h-11 !px-2.5" :aria-label="`${t('common.remove')}: ${line.name}`" @click="$emit('remove')"><Trash2 class="size-5 text-danger" aria-hidden="true" /></button>
        <Stepper fixed :model-value="line.qty" @update:model-value="$emit('qty', $event)" />
      </div>
      <div v-else class="flex items-center gap-1 text-ink-2">
        <Lock class="size-4" aria-hidden="true" />
        <button v-if="!frozen" class="btn btn-ghost !min-h-11 !px-2.5" :aria-label="t('order.void')" @click="$emit('void')"><Trash2 class="size-5" aria-hidden="true" /></button>
      </div>
    </div>
  </li>
</template>
