<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { formatQty, isDecimalUnit, validQty, type Unit } from '@pos/shared';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import Btn from '../../shared/ui/Btn.vue';
import Money from '../../shared/ui/Money.vue';
import { t } from '../../shared/i18n/index.ts';

/** Ask "how much?" for weighed or measured items (0.25 kg of rice). Quick buttons cover the usual amounts. */
const props = defineProps<{ open: boolean; name: string; unit: Unit; pricePaise: number; initial?: number }>();
const emit = defineEmits<{ close: []; confirm: [qty: number] }>();
const text = ref(''), err = ref('');
watch(() => props.open, (o) => { if (o) { text.value = props.initial ? formatQty(props.initial) : ''; err.value = ''; } });
const qty = computed(() => Number(text.value));
const presets = computed(() => (isDecimalUnit(props.unit) ? [0.25, 0.5, 1, 2, 5] : [1, 2, 5, 10, 12]));
function submit() {
  if (!validQty(props.unit, qty.value)) { err.value = t(isDecimalUnit(props.unit) ? 'sell.qtyBad' : 'sell.qtyWhole'); return; }
  emit('confirm', qty.value);
}
</script>

<template>
  <FormSheet :open="open" :title="name" :submit-label="t('sell.add')" @close="emit('close')" @submit="submit">
    <Field required :label="`${t('sell.qty')} (${unit})`" :error="err" v-slot="{ id }">
      <input :id="id" v-model="text" class="field num text-3xl" inputmode="decimal" autocomplete="off" autofocus />
    </Field>
    <div class="flex flex-wrap gap-2"><Btn v-for="p in presets" :key="p" :variant="qty === p ? 'selected' : 'secondary'" @click="text = formatQty(p)">{{ formatQty(p) }} {{ unit }}</Btn></div>
    <p v-if="validQty(unit, qty)" class="text-center text-ink-2">{{ formatQty(qty) }} {{ unit }} × <Money :paise="pricePaise" /> = <span class="text-xl font-bold text-ink"><Money :paise="Math.round(qty * pricePaise)" /></span></p>
  </FormSheet>
</template>
