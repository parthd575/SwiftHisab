<script setup lang="ts">
import { Armchair as EmptyArmchair, ArrowUpDown, Plus } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import GuestPicker from '../../shared/ui/GuestPicker.vue';
import TableCard from './TableCard.vue';
import { isGarden } from './status.ts';
import { TABLE_STATUS } from './status.ts';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Floor, Order, TableRow, TableStatus } from '../../shared/api/types.ts';
import { t } from '../../shared/i18n/index.ts';
import { useNow } from '../../shared/lib/clock.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { vRoving } from '../../shared/lib/roving.ts';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import { useOpenLink } from '../../shared/lib/openLink.ts';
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

// Seats drawn as chairs: half on each long side, the odd one on top. More than four a side would not fit.
const chairs = (seats: number, side: 'top' | 'bottom') => Math.min(4, side === 'top' ? Math.ceil(seats / 2) : Math.floor(seats / 2));
const CHAIR: Record<TableStatus, string> = { vacant: '', occupied: '[--chair:var(--accent-strong)]', bill_printed: '[--chair:var(--info)]', cleaning: '[--chair:var(--teal)]' };

const counts = computed(() => [
  { id: 'all' as const, n: onFloor.value.length, tone: 'neutral' as const, icon: undefined, label: 'floor.all' as const },
  ...(['vacant', 'occupied', 'bill_printed', 'cleaning'] as const).map((s) => ({ id: s, n: onFloor.value.filter((x) => x.status === s).length, ...TABLE_STATUS[s] })),
]);
const takeaway = useNewTakeaway();
const cashier = () => !!role() && roleAtLeast(role()!, 'cashier');
useShortcuts([{ keys: 't', label: 'sc.newTakeaway', group: 'sc.g.floor', run: () => takeaway.mutate(), when: cashier }]);
useOpenLink(() => !!tables.data.value, (id) => { const x = tables.data.value?.find((y) => y.id === id); if (x && x.status !== 'cleaning') tap(x); });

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
    <!-- Rooms, then status counts. One row where there is room; two that scroll sideways on a phone, so tables start high. -->
    <div class="mb-3 flex flex-col gap-2 xl:flex-row xl:items-center">
      <div class="flex min-w-0 items-center gap-2">
        <div v-if="floors.data.value?.length" class="flex min-w-0 flex-1 gap-2 overflow-x-auto" role="tablist">
          <Btn v-for="f in [{ id: 'all', name: t('floor.mine') }, ...floors.data.value]" :key="f.id" :variant="floorId === f.id ? 'selected' : 'secondary'" role="tab" :aria-selected="floorId === f.id" class="shrink-0" @click="floorId = f.id">{{ f.name }}</Btn>
        </div>
        <label class="relative ml-auto shrink-0 rounded-ctl has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent-strong xl:order-last">
          <!-- Phone: an icon button with the native picker laid over it. -->
          <span class="grid size-12 place-items-center sm:hidden" :class="sort === 'name' ? 'rounded-ctl bg-surface shadow-[var(--lift)]' : 'rounded-ctl bg-pick text-pick-ink'" aria-hidden="true"><ArrowUpDown class="size-5" /></span>
          <select v-model="sort" class="field max-sm:absolute max-sm:inset-0 max-sm:opacity-0 sm:!w-auto" :aria-label="t('floor.sort')"><option v-for="[v, k] in SORTS" :key="v" :value="v">{{ t(k) }}</option></select>
        </label>
      </div>
      <div class="-mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:px-0.5 xl:flex-1" role="group" :aria-label="t('floor.filter')">
        <button v-for="c in counts" :key="c.id" type="button" class="inline-flex min-h-11 shrink-0 items-center rounded-ctl" :aria-pressed="status === c.id" @click="status = status === c.id ? 'all' : c.id">
          <span class="chip num !gap-1.5 !px-3 !py-1.5" :class="status === c.id ? 'bg-pick text-pick-ink' : ['bg-surface', 'text' in c ? c.text : 'text-ink']"><component :is="c.icon" v-if="c.icon" class="size-4" aria-hidden="true" /><b>{{ c.n }}</b>{{ t(c.label) }}</span>
        </button>
      </div>
      <Btn v-if="cashier()" variant="primary" class="max-sm:hidden xl:ml-auto" :loading="takeaway.isPending.value" @click="takeaway.mutate()"><Plus class="size-5" aria-hidden="true" />{{ t('order.takeaway') }}</Btn>
    </div>

    <AsyncState :icon="EmptyArmchair" :q="tables" :is-empty="(d) => d.length === 0" :empty="t('floor.empty')" :hint="t('floor.emptyHint')">
      <p v-if="!visible.length" class="py-10 text-center text-ink-2">{{ t('floor.noMatch') }}</p>
      <div v-roving="'[data-nav]'" class="grid grid-cols-2 gap-x-3 gap-y-6 py-2 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]">
        <div v-for="x in visible" :key="x.id" class="relative">
          <span v-for="side in (['top', 'bottom'] as const)" :key="side" class="chairs" :class="[`chairs-${side}`, CHAIR[x.status]]" aria-hidden="true"><i v-for="n in chairs(x.seats, side)" :key="n" /></span>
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
