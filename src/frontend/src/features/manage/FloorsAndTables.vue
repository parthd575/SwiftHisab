<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { Pencil, Plus } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Field from '../../shared/ui/Field.vue';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Stepper from '../../shared/ui/Stepper.vue';
import NameSheet from './NameSheet.vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath } from '../../shared/api/query.ts';
import { useResource } from '../../shared/api/resource.ts';
import type { Floor, TableRow } from '../../shared/api/types.ts';
import { t } from '../../shared/i18n/index.ts';
import { toast } from '../../shared/lib/toast.ts';

const floors = useResource<Floor>('/floors');
const tables = useResource<TableRow>('/tables');
const floorId = ref('');
const editingFloor = ref<{ floor: Floor | null } | null>(null);
const editingTable = ref<TableRow | null>(null);
const bulk = ref(false);
const tf = reactive({ name: '', seats: 4, floorId: '' });
const bf = reactive({ prefix: 'T', start: 1, count: 6, seats: 4 });

// Default to the first floor once loaded; keep the selection if it still exists.
watch(floors.items, (f) => { if (!f.some((x) => x.id === floorId.value)) floorId.value = f[0]?.id ?? ''; }, { immediate: true });
const here = computed(() => tables.items.value.filter((x) => x.floorId === floorId.value).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));
const selected = computed(() => floors.items.value.find((f) => f.id === floorId.value) ?? null);
const ok = (fn?: () => void) => ({ onSuccess: () => { toast(t('mg.saved')); fn?.(); } });

function openTable(x: TableRow) { Object.assign(tf, { name: x.name, seats: x.seats, floorId: x.floorId }); editingTable.value = x; }
function openBulk() {
  // Continue numbering after the highest existing number so names never collide.
  const max = Math.max(0, ...here.value.map((x) => parseInt(x.name.replace(/\D+/g, ''), 10) || 0));
  Object.assign(bf, { start: max + 1 }); bulk.value = true;
}
const saveFloor = (v: { name: string }) => floors.save.mutate({ id: editingFloor.value?.floor?.id, body: { name: v.name } }, ok(() => (editingFloor.value = null)));
const removeFloor = () => editingFloor.value?.floor && floors.remove.mutate(editingFloor.value.floor.id, ok(() => (editingFloor.value = null)));
const saveTable = () => tf.name.trim() && editingTable.value && tables.save.mutate({ id: editingTable.value.id, body: { name: tf.name.trim(), seats: tf.seats, floorId: tf.floorId } }, ok(() => (editingTable.value = null)));
const removeTable = () => editingTable.value && tables.remove.mutate(editingTable.value.id, ok(() => (editingTable.value = null)));

// "T1..T12" in one go: setting up a 20-table room one dialog at a time would be a deal-breaker.
const addMany = useAction(async (_: void, key) => {
  for (let i = 0; i < bf.count; i++) await api('POST', outletPath('/tables'), { key: `${key}:${i}`, body: { floorId: floorId.value, name: `${bf.prefix.trim()}${bf.start + i}`, seats: bf.seats } });
}, { invalidate: () => [outletKey('tables')], onSuccess: () => { toast(t('mg.saved')); bulk.value = false; } });
</script>

<template>
  <section class="space-y-3">
    <h2 class="font-semibold">{{ t('mg.floors') }}</h2>
    <AsyncState :q="floors.list" :is-empty="(d) => d.length === 0" :empty="t('mg.noFloors')" :hint="t('mg.noFloorsHint')">
      <template #empty><Btn variant="primary" class="mt-3" @click="editingFloor = { floor: null }"><Plus class="size-5" aria-hidden="true" />{{ t('mg.addFloor') }}</Btn></template>
      <div class="-mx-4 flex gap-2 overflow-x-auto px-4" role="tablist">
        <Btn v-for="f in floors.items.value" :key="f.id" role="tab" :aria-selected="floorId === f.id" :variant="floorId === f.id ? 'selected' : 'secondary'" class="shrink-0 !min-h-11" @click="floorId = f.id">{{ f.name }}</Btn>
        <Btn class="shrink-0 !min-h-11" :aria-label="t('mg.addFloor')" @click="editingFloor = { floor: null }"><Plus class="size-5" aria-hidden="true" /></Btn>
        <Btn v-if="selected" class="shrink-0 !min-h-11" :aria-label="t('mg.editFloor')" @click="editingFloor = { floor: selected }"><Pencil class="size-5" aria-hidden="true" /></Btn>
      </div>
      <div class="grid grid-cols-3 gap-2 md:grid-cols-5">
        <button v-for="x in here" :key="x.id" type="button" class="card flex min-h-16 flex-col items-start justify-center px-3 text-left" @click="openTable(x)">
          <span class="font-bold">{{ x.name }}</span><span class="text-sm text-ink-2">{{ t('floor.seats', { n: x.seats }) }}</span>
        </button>
        <Btn class="min-h-16" @click="openBulk"><Plus class="size-5" aria-hidden="true" />{{ t('mg.addTables') }}</Btn>
      </div>
    </AsyncState>

    <NameSheet :open="!!editingFloor" :title="editingFloor?.floor ? t('mg.editFloor') : t('mg.addFloor')" :name="editingFloor?.floor?.name ?? ''" :removable="!!editingFloor?.floor"
      :busy="floors.save.isPending.value" @close="editingFloor = null" @save="saveFloor" @remove="removeFloor" />

    <FormSheet :open="!!editingTable" :title="t('mg.editTable')" :busy="tables.save.isPending.value" :remove-label="editingTable?.status === 'vacant' ? t('common.remove') : undefined" @close="editingTable = null" @submit="saveTable" @remove="removeTable">
      <Field :label="t('common.name')" required v-slot="{ id }"><input :id="id" v-model="tf.name" class="field" maxlength="30" autocomplete="off" /></Field>
      <Field :label="t('mg.floor')" v-slot="{ id }"><select :id="id" v-model="tf.floorId" class="field"><option v-for="f in floors.items.value" :key="f.id" :value="f.id">{{ f.name }}</option></select></Field>
      <div class="flex items-center justify-between"><span class="label !mb-0">{{ t('mg.seats') }}</span><Stepper v-model="tf.seats" :max="100" @remove="tf.seats = 1" /></div>
      <Chip v-if="editingTable && editingTable.status !== 'vacant'" tone="accent">{{ t(`status.${editingTable.status}`) }}</Chip>
    </FormSheet>

    <FormSheet :open="bulk" :title="t('mg.addTables')" :busy="addMany.isPending.value" @close="bulk = false" @submit="addMany.mutate()">
      <div class="grid grid-cols-3 gap-3">
        <Field :label="t('mg.tablePrefix')" v-slot="{ id }"><input :id="id" v-model="bf.prefix" class="field" maxlength="5" autocomplete="off" /></Field>
        <Field :label="t('mg.tableStart')" v-slot="{ id }"><input :id="id" v-model.number="bf.start" type="number" min="1" class="field num" /></Field>
        <Field :label="t('mg.tableCount')" v-slot="{ id }"><input :id="id" v-model.number="bf.count" type="number" min="1" max="50" class="field num" /></Field>
      </div>
      <div class="flex items-center justify-between"><span class="label !mb-0">{{ t('mg.seats') }}</span><Stepper v-model="bf.seats" :max="100" @remove="bf.seats = 1" /></div>
      <p class="text-ink-2">{{ bf.prefix }}{{ bf.start }}, {{ bf.prefix }}{{ bf.start + 1 }} … {{ bf.prefix }}{{ bf.start + Math.max(0, bf.count - 1) }}</p>
    </FormSheet>
  </section>
</template>
