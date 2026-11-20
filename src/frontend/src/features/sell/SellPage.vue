<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import SellDesk from './SellDesk.vue';

/** Finds (or opens) the bill being built at the counter. Several can be held at once; a new one starts when the last is paid. */
interface Row { id: string; channel: string; status: 'open' | 'billed'; subtotalPaise: number }
const orders = useOutletQuery<Row[]>(() => '/orders', { live: 8000 });
const bills = computed(() => (orders.data.value ?? []).filter((o) => o.channel === 'counter' && o.status === 'open'));
const read = () => { try { return localStorage.getItem('pos.sell') ?? ''; } catch { return ''; } };
const current = ref(read());
const create = useAction((_: void, key) => api<{ id: string }>('POST', outletPath('/orders'), { body: { channel: 'counter' }, key }), {
  invalidate: () => [outletKey('orders')], onSuccess: (o) => { current.value = o.id; },
});
watch(() => orders.data.value, (d) => {
  if (!d || bills.value.some((b) => b.id === current.value) || create.isPending.value) return;
  if (bills.value[0]) current.value = bills.value[0].id; else create.mutate();
}, { immediate: true });
watch(current, (v) => { try { localStorage.setItem('pos.sell', v); } catch { /* private mode */ } });
// Held bills shown as tabs: the current one plus any other bill that has items in it.
const tabs = computed(() => bills.value.filter((b) => b.id === current.value || b.subtotalPaise > 0));
</script>

<template>
  <SellDesk v-if="current && bills.some((b) => b.id === current)" :key="current" :id="current" :bills="tabs" @new-bill="create.mutate()" @switch="(id) => (current = id)" />
  <div v-else class="mx-auto grid max-w-[90rem] gap-3 px-4 pt-4 lg:grid-cols-[1fr_26rem] lg:px-8" aria-busy="true" aria-label="Loading">
    <div class="space-y-3"><div class="h-14 animate-pulse rounded-ctl bg-sunk" /><div class="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4"><div v-for="i in 8" :key="i" class="h-24 animate-pulse rounded-card bg-sunk" /></div></div>
    <div class="hidden h-96 animate-pulse rounded-card bg-sunk lg:block" />
  </div>
</template>
