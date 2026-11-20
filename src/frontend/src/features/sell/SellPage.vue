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
  <p v-else class="p-10 text-center text-ink-2" aria-busy="true">…</p>
</template>
