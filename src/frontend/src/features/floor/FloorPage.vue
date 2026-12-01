<script setup lang="ts">
import { Armchair as EmptyArmchair } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import GuestPicker from '../../shared/ui/GuestPicker.vue';
import TableCard from './TableCard.vue';
import { isGarden } from './status.ts';
import Chip from '../../shared/ui/Chip.vue';
import { TABLE_STATUS } from './status.ts';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Floor, Order, TableRow, TableStatus } from '../../shared/api/types.ts';
import { t } from '../../shared/i18n/index.ts';
import { useNow } from '../../shared/lib/clock.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { vRoving } from '../../shared/lib/roving.ts';
import { usePaletteSource, useShortcuts } from '../../shared/lib/shortcuts.ts';
import { role } from '../../shared/lib/session.ts';
import { useNewTakeaway, seedOrder } from '../order/actions.ts';
import { roleAtLeast, uuidv7 } from '@pos/shared';

const router = useRouter();
const now = useNow();
const { settings } = useOutletRecord();
const floorId = ref<string>('all');
const picking = ref<TableRow | null>(null);
const pax = ref(2);
const status = ref<TableStatus | 'all'>('all');
const sort = ref<'name' | 'longest' | 'bill'>('name');
const SORTS = [['name', 'floor.sort.name'], ['longest', 'floor.sort.longest'], ['bill', 'floor.sort.bill']] as const;

// Tables poll every 5s while visible: other captains' changes appear without a refresh.
const tables = useOutletQuery<TableRow[]>(() => '/tables', { live: 5000 });
const floors = useOutletQuery<Floor[]>(() => '/floors', { stale: 60_000 });
const floorName = (id: string) => floors.data.value?.find((f) => f.id === id)?.name;

const byName = (a: TableRow, b: TableRow) => a.name.localeCompare(b.name, undefined, { numeric: true });
const SORT_FN = {
  name: byName,
  longest: (a: TableRow, b: TableRow) => (a.orderOpenedAt ? Date.parse(a.orderOpenedAt) : Infinity) - (b.orderOpenedAt ? Date.parse(b.orderOpenedAt) : Infinity) || byName(a, b),
  bill: (a: TableRow, b: TableRow) => (b.runningTotalPaise ?? 0) - (a.runningTotalPaise ?? 0) || byName(a, b),
};
// Counts follow the floor tab (so the chips always add up to what you could see); the status chip then narrows the grid.
const onFloor = computed(() => (tables.data.value ?? []).filter((x) => floorId.value === 'all' || x.floorId === floorId.value));
const visible = computed(() => onFloor.value.filter((x) => status.value === 'all' || x.status === status.value).sort(SORT_FN[sort.value]));

const open = useAction((input: { id: string; table: TableRow; pax?: number }, key) =>
  api<Order>('POST', outletPath('/orders'), { body: { id: input.id, tableId: input.table.id, ...(input.pax ? { pax: input.pax } : {}) }, key }).then((r) => ('id' in r ? r : { id: input.id })),
  {
    optimistic: (c, input) => {
      const prevTables = c.getQueryData<TableRow[]>(outletKey('tables', '/tables'));
      if (prevTables) c.setQueryData(outletKey('tables', '/tables'), prevTables.map((t) => (t.id === input.table.id ? { ...t, status: 'occupied' as const, activeOrderId: input.id } : t)));
      const rollbackOrder = seedOrder(c, input.id, { channel: 'dine_in', table: { id: input.table.id, name: input.table.name }, pax: input.pax ?? null });
      return () => { c.setQueryData(outletKey('tables', '/tables'), prevTables); rollbackOrder(); };
    },
    invalidate: () => [outletKey('tables')],
    onSuccess: (o) => router.push(`/order/${o.id}`),
  });

const ready = useAction((table: TableRow, key) => api('PATCH', outletPath(`/tables/${table.id}/status`), { body: { status: 'vacant' }, key }),
  { invalidate: () => [outletKey('tables')] });

const counts = computed(() => [
  { id: 'all' as const, n: onFloor.value.length, tone: 'neutral' as const, icon: undefined, label: 'floor.all' as const },
  ...(['vacant', 'occupied', 'bill_printed', 'cleaning'] as const).map((s) => ({ id: s, n: onFloor.value.filter((x) => x.status === s).length, ...TABLE_STATUS[s] })),
]);
const takeaway = useNewTakeaway();
const cashier = () => !!role() && roleAtLeast(role()!, 'cashier');
useShortcuts([{ keys: 't', label: 'sc.newTakeaway', group: 'sc.g.floor', run: () => takeaway.mutate(), when: cashier }]);
usePaletteSource(() => (tables.data.value ?? []).filter((x) => x.status !== 'cleaning').map((x) => ({
  id: `table:${x.id}`, label: x.name, group: 'cp.tables' as const, hint: t(TABLE_STATUS[x.status].label), keywords: 'table', run: () => tap(x),
})));

function tap(x: TableRow) {
  if (x.status === 'bill_printed' && x.activeOrderId) return router.push(`/order/${x.activeOrderId}/pay`);
  if (x.activeOrderId) return router.push(`/order/${x.activeOrderId}`);
  // Venues that never track guest counts can skip the question entirely (Settings > Kitchen & tables).
  if (!settings.value.kitchen.askGuests) { open.mutate({ id: uuidv7(), table: x }); return; }
  pax.value = Math.min(2, x.seats); picking.value = x;
}
</script>

<template>
  <main class="page">
    <div class="mb-4 flex flex-wrap items-center gap-2" role="group" :aria-label="t('floor.filter')">
      <button v-for="c in counts" :key="c.id" type="button" class="rounded-full outline-offset-2" :aria-pressed="status === c.id" @click="status = status === c.id ? 'all' : c.id">
        <Chip :tone="c.tone" :icon="c.icon" class="num !py-1.5 transition" :class="status === c.id ? 'ring-2 ring-current' : 'opacity-80 hover:opacity-100'"><span class="font-bold">{{ c.n }}</span> {{ t(c.label) }}</Chip>
      </button>
      <select v-model="sort" class="field ml-auto !min-h-11 !w-auto" :aria-label="t('floor.sort')"><option v-for="[v, k] in SORTS" :key="v" :value="v">{{ t(k) }}</option></select>
    </div>
    <div v-if="floors.data.value?.length" class="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0" role="tablist">
      <Btn v-for="f in [{ id: 'all', name: t('floor.mine') }, ...floors.data.value]" :key="f.id" :variant="floorId === f.id ? 'primary' : 'secondary'" role="tab" :aria-selected="floorId === f.id" class="shrink-0" @click="floorId = f.id">{{ f.name }}</Btn>
    </div>

    <AsyncState :icon="EmptyArmchair" :q="tables" :is-empty="(d) => d.length === 0" :empty="t('floor.empty')" :hint="t('floor.emptyHint')">
      <p v-if="!visible.length" class="py-10 text-center text-ink-2">{{ t('floor.noMatch') }}</p>
      <div v-roving="'[data-nav]'" class="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
        <div v-for="x in visible" :key="x.id" class="relative">
          <TableCard :table="x" :now="now" :slow-min="settings.kitchen.slowTableMin" :garden="isGarden(floorName(x.floorId))" class="w-full" @click="tap(x)" />
          <Btn v-if="x.status === 'cleaning'" variant="secondary" class="absolute inset-x-2 bottom-2 !min-h-11 bg-surface" :loading="ready.isPending.value && ready.variables.value?.id === x.id" @click.stop="ready.mutate(x)">{{ t('floor.ready') }}</Btn>
        </div>
      </div>
    </AsyncState>

    <Sheet :open="!!picking" :title="picking ? `${picking.name} · ${t('floor.guests')}` : ''" @close="picking = null">
      <GuestPicker v-model="pax" />
      <Btn variant="primary" lg class="mt-4 w-full" :loading="open.isPending.value" @click="picking && open.mutate({ id: uuidv7(), table: picking, pax }, { onSettled: () => (picking = null) })">{{ t('floor.open') }}</Btn>
    </Sheet>
  </main>
</template>
