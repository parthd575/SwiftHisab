<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { parseRupees, rupeesText } from '@pos/shared';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Field from '../../shared/ui/Field.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Btn from '../../shared/ui/Btn.vue';
import Switch from '../../shared/ui/Switch.vue';
import NamesFields from './NamesFields.vue';
import { t, type Key } from '../../shared/i18n/index.ts';
import type { Category, ItemRow, ModifierGroup, Station, VegType } from '../../shared/api/types.ts';

const props = defineProps<{ open: boolean; item: ItemRow | null; categories: Category[]; stations: Station[]; groups: ModifierGroup[]; defaultCategory?: string; defaultGst?: number; busy?: boolean }>();
const emit = defineEmits<{ close: []; save: [body: Record<string, unknown>]; remove: [] }>();

const f = reactive({ name: '', names: {} as Record<string, string>, price: '', categoryId: '', stationId: '', gstRateBps: 500, vegType: 'veg' as VegType, groupIds: [] as string[], isFavourite: false });
const errors = ref<{ name?: string; price?: string }>({});
watch(() => props.open, (o) => {
  if (!o) return;
  const i = props.item;
  Object.assign(f, { name: i?.name ?? '', names: { ...i?.names }, price: i ? rupeesText(i.basePricePaise) : '', categoryId: i?.categoryId ?? props.defaultCategory ?? '',
    stationId: i?.stationId ?? props.stations[0]?.id ?? '', gstRateBps: i?.gstRateBps ?? props.defaultGst ?? 500, vegType: i?.vegType ?? 'veg', groupIds: [...(i?.modifierGroupIds ?? [])], isFavourite: i?.isFavourite ?? false });
  errors.value = {};
});

const GST = [0, 5, 12, 18, 28].map((p) => ({ value: p * 100, label: `${p}%` }));
const TYPES = (['veg', 'non_veg', 'egg', 'jain'] as const).map((v) => ({ value: v, label: t(`mg.type.${v}` as Key) }));
const toggleGroup = (id: string) => { f.groupIds = f.groupIds.includes(id) ? f.groupIds.filter((x) => x !== id) : [...f.groupIds, id]; };

function submit() {
  const price = parseRupees(f.price);
  errors.value = { name: f.name.trim() ? undefined : t('err.required'), price: price === null ? t('err.required') : undefined };
  if (errors.value.name || errors.value.price) return;
  emit('save', { name: f.name.trim(), names: f.names, basePricePaise: price, categoryId: f.categoryId || null, stationId: f.stationId || null,
    gstRateBps: f.gstRateBps, vegType: f.vegType, modifierGroupIds: f.groupIds, isFavourite: f.isFavourite });
}
</script>

<template>
  <FormSheet :open="open" :title="item ? t('mg.editItem') : t('mg.newItem')" :busy="busy" :remove-label="item ? t('common.remove') : undefined" @close="emit('close')" @submit="submit" @remove="emit('remove')">
    <Field :label="t('common.name')" required :error="errors.name" v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="120" autocomplete="off" /></Field>
    <NamesFields v-model="f.names" :source="f.name" />
    <div class="grid grid-cols-2 gap-3">
      <Field :label="t('mg.price')" required :error="errors.price" v-slot="{ id }"><input :id="id" v-model="f.price" class="field num" inputmode="decimal" autocomplete="off" /></Field>
      <Field :label="t('mg.category')" v-slot="{ id }">
        <select :id="id" v-model="f.categoryId" class="field"><option value="">{{ t('mg.noCategory') }}</option><option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option></select>
      </Field>
    </div>
    <Field :label="t('mg.type')"><Segmented v-model="f.vegType" :options="TYPES" :label="t('mg.type')" /></Field>
    <Field v-if="stations.length" :label="t('mg.station')" v-slot="{ id }">
      <select :id="id" v-model="f.stationId" class="field"><option v-for="s in stations" :key="s.id" :value="s.id">{{ s.name }}</option></select>
    </Field>
    <Field :label="t('mg.gst')"><Segmented v-model="f.gstRateBps" :options="GST" :label="t('mg.gst')" /></Field>
    <Switch v-model="f.isFavourite"><span class="block font-medium">{{ t('mg.favourite') }}</span><span class="block text-sm font-normal text-ink-2">{{ t('mg.favouriteHint') }}</span></Switch>
    <div v-if="groups.length">
      <p class="label">{{ t('mg.pickChoices') }}</p>
      <div class="flex flex-wrap gap-2"><Btn v-for="g in groups" :key="g.id" :variant="f.groupIds.includes(g.id) ? 'selected' : 'secondary'" :aria-pressed="f.groupIds.includes(g.id)" @click="toggleGroup(g.id)">{{ g.name }}</Btn></div>
    </div>
  </FormSheet>
</template>
