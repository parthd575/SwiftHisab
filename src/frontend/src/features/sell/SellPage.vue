<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { uuidv7 } from '@pos/shared';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import { seedOrder } from '../order/actions.ts';
import SellDesk from './SellDesk.vue';
import PayPanel from '../billing/PayPanel.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import { t } from '../../shared/i18n/index.ts';
import { useMedia } from '../../shared/lib/media.ts';

/** Finds (or opens) the bill being built at the counter. Several can be held at once; a new one starts when the last is paid. */
interface Row { id: string; channel: string; status: 'open' | 'billed'; subtotalPaise: number }
const orders = useOutletQuery<Row[]>(() => '/orders', { live: 30_000 }); // only to notice bills held on another till; this till's own writes refresh it at once
// Issued but unpaid bills stay as tabs, so leaving the payment screen never makes a bill look settled; only open ones are picked automatically.
const bills = computed(() => (orders.data.value ?? []).filter((o) => o.channel === 'counter' && (o.status === 'open' || o.status === 'billed')));
const openBills = computed(() => bills.value.filter((o) => o.status === 'open'));
const read = () => { try { return localStorage.getItem('pos.sell') ?? ''; } catch { return ''; } };
const current = ref(read());
const create = useAction((id: string, key) => api<{ id: string }>('POST', outletPath('/orders'), { body: { id, channel: 'counter' }, key }).then((r) => ('id' in r ? r : { id })), {
  optimistic: (c, id) => {
    const prevCurrent = current.value;
    current.value = id;
    const rollback = seedOrder(c, id, { channel: 'counter' });
    return () => { current.value = prevCurrent; rollback(); };
  },
  invalidate: () => [outletKey('orders')], onSuccess: (o) => { current.value = o.id; },
});
watch([() => orders.data.value, () => orders.isError.value], ([d, err]) => {
  if (bills.value.some((b) => b.id === current.value) || create.isPending.value) return;
  if (openBills.value[0]) { current.value = openBills.value[0].id; return; }
  if (d || err) create.mutate(uuidv7());
}, { immediate: true });
watch(current, (v) => { try { localStorage.setItem('pos.sell', v); } catch { /* private mode */ } });
// Desktop: payment is collected in a dialog over the sell screen instead of on its own page. It lives here, not in the desk,
// because settling the bill moves the screen on to the next one; the dialog must outlast that to show the change due and offer a print.
const desktop = useMedia('(min-width: 1024px)');
const paying = ref<string | null>(null);
// Held bills shown as tabs: the current one plus any other bill that has items in it.
const tabs = computed(() => bills.value.filter((b) => b.id === current.value || b.subtotalPaise > 0));
</script>

<template>
  <SellDesk v-if="current && bills.some((b) => b.id === current)" :key="current" :id="current" :bills="tabs" :pay="desktop ? (id) => (paying = id) : undefined" @new-bill="create.mutate(uuidv7())" @switch="(id) => (current = id)" />
  <div v-else class="mx-auto grid max-w-[90rem] gap-3 px-4 pt-4 lg:grid-cols-[1fr_26rem] lg:px-8" aria-busy="true" aria-label="Loading">
    <div class="space-y-3"><div class="h-14 animate-pulse rounded-ctl bg-sunk" /><div class="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4"><div v-for="i in 8" :key="i" class="h-24 animate-pulse rounded-card bg-sunk" /></div></div>
    <div class="hidden h-96 animate-pulse rounded-card bg-sunk lg:block" />
  </div>
  <Sheet :open="!!paying" :title="t('pay.title')" @close="paying = null">
    <PayPanel v-if="paying" :id="paying" in-dialog @next="paying = null" />
  </Sheet>
</template>
