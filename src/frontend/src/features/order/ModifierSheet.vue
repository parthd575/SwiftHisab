<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Sheet from '../../shared/ui/Sheet.vue';
import Btn from '../../shared/ui/Btn.vue';
import Money from '../../shared/ui/Money.vue';
import { localName, t } from '../../shared/i18n/index.ts';
import type { MenuItem, Modifier, ModifierGroup } from '../../shared/api/types.ts';
import { missingRequired, unitPrice } from './model.ts';

const props = defineProps<{ item: MenuItem | null; groups: ModifierGroup[]; initial: Modifier[] }>();
const emit = defineEmits<{ close: []; add: [v: { modifiers: Modifier[]; note: string }] }>();
const picked = ref<Modifier[]>([]);
const note = ref('');
watch(() => props.item, () => { picked.value = [...props.initial]; note.value = ''; });

const sel = (m: Modifier) => picked.value.some((x) => x.id === m.id);
function toggle(g: ModifierGroup, m: Modifier) {
  if (sel(m)) { picked.value = picked.value.filter((x) => x.id !== m.id); return; }
  const inGroup = picked.value.filter((x) => x.groupId === g.id);
  // Single-choice groups swap; multi-choice groups stop at their max.
  if (g.maxSelect === 1) picked.value = [...picked.value.filter((x) => x.groupId !== g.id), m];
  else if (inGroup.length < g.maxSelect) picked.value = [...picked.value, m];
}
const blocked = computed(() => !props.item || missingRequired(props.item, props.groups, picked.value));
const price = computed(() => (props.item ? unitPrice(props.item, picked.value) : 0));
</script>

<template>
  <Sheet :open="!!item" :title="item ? localName(item) : ''" @close="emit('close')">
    <div v-for="g in groups" :key="g.id" class="mb-4">
      <p class="label">{{ g.name }}<span v-if="g.minSelect"> · required</span></p>
      <div class="flex flex-wrap gap-2">
        <Btn v-for="m in g.modifiers" :key="m.id" :variant="sel(m) ? 'selected' : 'secondary'" :aria-pressed="sel(m)" @click="toggle(g, m)">
          {{ localName(m) }}<span v-if="m.priceDeltaPaise" class="num text-sm opacity-80">+<Money :paise="m.priceDeltaPaise" /></span>
        </Btn>
      </div>
    </div>
    <label class="label" for="note">{{ t('order.note') }}</label>
    <input id="note" v-model="note" class="field mb-4" maxlength="200" />
    <Btn variant="primary" lg class="w-full" :disabled="blocked" @click="emit('add', { modifiers: picked, note: note.trim() })">{{ t('order.add') }} · <Money :paise="price" /></Btn>
  </Sheet>
</template>
