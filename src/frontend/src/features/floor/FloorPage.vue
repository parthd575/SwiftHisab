<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import TableCard from './TableCard.vue';
import Chip from '../../shared/ui/Chip.vue';
import { TABLE_STATUS } from './status.ts';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Floor, Order, TableRow } from '../../shared/api/types.ts';
import { t } from '../../shared/i18n/index.ts';
import { useNow } from '../../shared/lib/clock.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';

const router = useRouter();
const now = useNow();
const { settings } = useOutletRecord();
const floorId = ref<string>('all');
const picking = ref<TableRow | null>(null);
const pax = ref(2);

// Tables poll every 5s while visible: other captains' changes appear without a refresh.
const tables = useOutletQuery<TableRow[]>(() => '/tables', { live: 5000 });
const floors = useOutletQuery<Floor[]>(() => '/floors', { stale: 60_000 });

const counts = computed(() => (['vacant', 'occupied', 'bill_printed', 'cleaning'] as const).map((s) => ({ s, n: (tables.data.value ?? []).filter((x) => x.status === s).length })));
const visible = computed(() => (tables.data.value ?? [])
  .filter((x) => floorId.value === 'all' || x.floorId === floorId.value)
  .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));

const open = useAction((input: { table: TableRow; pax?: number }, key) =>
  api<Order>('POST', outletPath('/orders'), { body: { tableId: input.table.id, ...(input.pax ? { pax: input.pax } : {}) }, key }),
  { invalidate: () => [outletKey('tables')], onSuccess: (o) => router.push(`/order/${o.id}`) });

const ready = useAction((table: TableRow, key) => api('PATCH', outletPath(`/tables/${table.id}/status`), { body: { status: 'vacant' }, key }),
  { invalidate: () => [outletKey('tables')] });

function tap(x: TableRow) {
  if (x.status === 'bill_printed' && x.activeOrderId) return router.push(`/order/${x.activeOrderId}/pay`);
  if (x.activeOrderId) return router.push(`/order/${x.activeOrderId}`);
  // Venues that never track guest counts can skip the question entirely (Settings > Kitchen & tables).
  if (!settings.value.kitchen.askGuests) { open.mutate({ table: x }); return; }
  pax.value = Math.min(2, x.seats); picking.value = x;
}
</script>

<template>
  <main class="page">
    <div class="mb-4 flex flex-wrap items-center gap-2" :aria-label="t('nav.floor')">
      <Chip v-for="c in counts" :key="c.s" :tone="TABLE_STATUS[c.s].tone" :icon="TABLE_STATUS[c.s].icon" class="num !py-1.5"><span class="font-bold">{{ c.n }}</span> {{ t(TABLE_STATUS[c.s].label) }}</Chip>
    </div>
    <div v-if="floors.data.value?.length" class="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0" role="tablist">
      <Btn v-for="f in [{ id: 'all', name: t('floor.mine') }, ...floors.data.value]" :key="f.id" :variant="floorId === f.id ? 'primary' : 'secondary'" role="tab" :aria-selected="floorId === f.id" class="shrink-0" @click="floorId = f.id">{{ f.name }}</Btn>
    </div>

    <AsyncState :q="tables" :is-empty="(d) => d.length === 0" :empty="t('floor.empty')" :hint="t('floor.emptyHint')">
      <div class="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        <div v-for="x in visible" :key="x.id" class="relative">
          <TableCard :table="x" :now="now" :slow-min="settings.kitchen.slowTableMin" class="w-full" @click="tap(x)" />
          <Btn v-if="x.status === 'cleaning'" variant="secondary" class="absolute inset-x-2 bottom-2 !min-h-11 bg-surface" :loading="ready.isPending.value && ready.variables.value?.id === x.id" @click.stop="ready.mutate(x)">{{ t('floor.ready') }}</Btn>
        </div>
      </div>
    </AsyncState>

    <Sheet :open="!!picking" :title="picking ? `${picking.name} · ${t('floor.guests')}` : ''" @close="picking = null">
      <div class="grid grid-cols-4 gap-2">
        <Btn v-for="n in 8" :key="n" :variant="pax === n ? 'primary' : 'secondary'" class="!min-h-14 text-xl num" @click="pax = n">{{ n }}</Btn>
      </div>
      <Btn variant="primary" lg class="mt-4 w-full" :loading="open.isPending.value" @click="picking && open.mutate({ table: picking, pax }, { onSettled: () => (picking = null) })">{{ t('floor.open') }}</Btn>
    </Sheet>
  </main>
</template>
