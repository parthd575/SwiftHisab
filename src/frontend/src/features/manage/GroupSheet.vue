<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { Plus, X } from 'lucide-vue-next';
import { parseRupees, rupeesText } from '@pos/shared';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Btn from '../../shared/ui/Btn.vue';
import { t, type Key } from '../../shared/i18n/index.ts';
import type { ModifierGroup } from '../../shared/api/types.ts';
import type { ModRow } from './diff.ts';

const props = defineProps<{ open: boolean; group: ModifierGroup | null; busy?: boolean }>();
const emit = defineEmits<{ close: []; save: [v: { name: string; kind: ModifierGroup['kind']; minSelect: number; maxSelect: number; rows: ModRow[] }]; remove: [] }>();

const f = reactive({ name: '', kind: 'addon' as ModifierGroup['kind'], required: false, maxSelect: 1 });
const rows = ref<ModRow[]>([]);
const error = ref('');
watch(() => props.open, (o) => {
  if (!o) return;
  const g = props.group;
  Object.assign(f, { name: g?.name ?? '', kind: g?.kind ?? 'addon', required: (g?.minSelect ?? 0) > 0, maxSelect: g?.maxSelect ?? 1 });
  rows.value = g ? g.modifiers.map((m) => ({ id: m.id, name: m.name, price: rupeesText(m.priceDeltaPaise) })) : [{ name: '', price: '' }];
  error.value = '';
});

const KINDS = (['dietary', 'addon', 'variant'] as const).map((k) => ({ value: k, label: t(`mg.kind.${k}` as Key) }));
function submit() {
  const filled = rows.value.filter((r) => r.name.trim());
  if (!f.name.trim() || !filled.length) { error.value = t('err.required'); return; }
  if (filled.some((r) => r.price && parseRupees(r.price) === null)) { error.value = t('err.validation_failed'); return; }
  emit('save', { name: f.name.trim(), kind: f.kind, minSelect: f.required ? 1 : 0, maxSelect: Math.max(1, f.maxSelect), rows: rows.value });
}
</script>

<template>
  <FormSheet :open="open" :title="group ? t('mg.editGroup') : t('mg.newGroup')" :busy="busy" :remove-label="group ? t('common.remove') : undefined" @close="emit('close')" @submit="submit" @remove="emit('remove')">
    <Field :label="t('common.name')" required :error="error" v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="80" autocomplete="off" /></Field>
    <Field :label="t('mg.groupKind')"><Segmented v-model="f.kind" :options="KINDS" :label="t('mg.groupKind')" /></Field>
    <div class="grid grid-cols-2 items-end gap-3">
      <label class="flex min-h-12 items-center gap-3"><input v-model="f.required" type="checkbox" class="size-6 accent-[var(--accent)]" />{{ t('mg.required') }}</label>
      <Field :label="t('mg.max')" v-slot="{ id }"><input :id="id" v-model.number="f.maxSelect" type="number" min="1" max="10" class="field num" /></Field>
    </div>
    <div class="space-y-2">
      <div v-for="(r, i) in rows" :key="i" class="flex items-center gap-2">
        <input v-model="r.name" class="field" :placeholder="t('mg.choiceName')" :aria-label="t('mg.choiceName')" maxlength="80" />
        <input v-model="r.price" class="field num !w-28 shrink-0" inputmode="decimal" :placeholder="t('mg.extraPrice')" :aria-label="t('mg.extraPrice')" />
        <Btn variant="ghost" class="!px-2.5" :aria-label="t('common.remove')" @click="rows.splice(i, 1)"><X class="size-5" aria-hidden="true" /></Btn>
      </div>
      <Btn class="w-full" @click="rows.push({ name: '', price: '' })"><Plus class="size-5" aria-hidden="true" />{{ t('mg.addChoice') }}</Btn>
    </div>
  </FormSheet>
</template>
