<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Plus, ReceiptText, ScanBarcode } from 'lucide-vue-next';
import { formatMoney, isDecimalUnit, uuidv7 } from '@pos/shared';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import BillSheet from '../order/BillSheet.vue';
import QtySheet from './QtySheet.vue';
import SellCart from './SellCart.vue';
import CustomerSheet from '../customers/CustomerSheet.vue';
import { useSetOrderCustomer } from '../customers/customers.ts';
import { useOrder } from '../order/actions.ts';
import { useOutletQuery } from '../../shared/api/query.ts';
import type { Menu, MenuItem, OrderItem } from '../../shared/api/types.ts';
import { askApproval } from '../../shared/lib/approval.ts';
import { printBill } from '../../shared/print/print.ts';
import { rank } from '../../shared/lib/keys.ts';
import { useMedia } from '../../shared/lib/media.ts';
import { announce, usePaletteSource, useShortcuts } from '../../shared/lib/shortcuts.ts';
import { allNames, localName, t } from '../../shared/i18n/index.ts';

/** One counter bill: find or scan a product, it lands on the bill. Barcode scanners type the code and press Enter, so Enter on the search box does the right thing. */
const props = withDefaults(defineProps<{ id: string; bills?: { id: string; subtotalPaise: number }[]; mode?: 'sale' | 'job' }>(), { bills: () => [], mode: 'sale' });
const emit = defineEmits<{ newBill: []; switch: [id: string] }>();
const router = useRouter();
const o = useOrder(() => props.id);
const setCustomer = useSetOrderCustomer(() => props.id);
const menu = useOutletQuery<Menu>(() => '/menu', { stale: 5 * 60_000 });
const search = ref(''), searchEl = ref<HTMLInputElement>(), fine = useMedia('(pointer: fine)');
const qtyFor = ref<{ item: MenuItem; line?: OrderItem } | null>(null), pickCustomer = ref(false), billOpen = ref(false), cartOpen = ref(false);

const products = computed(() => [...(menu.data.value?.categories.flatMap((c) => c.items) ?? []), ...(menu.data.value?.uncategorized ?? [])].filter((i) => i.isAvailable));
const quick = computed(() => {
  const pop = menu.data.value?.popular ?? [];
  const ranked = [...products.value.filter((i) => i.isFavourite), ...pop.map((id) => products.value.find((i) => i.id === id)).filter((i): i is MenuItem => !!i)];
  return [...new Map(ranked.map((i) => [i.id, i])).values()].slice(0, 12).concat(ranked.length ? [] : products.value.slice(0, 12));
});
const results = computed(() => rank(products.value, search.value, (i) => `${allNames(i)} ${i.barcode ?? ''}`).slice(0, 40));
const shown = computed(() => (search.value.trim() ? results.value : quick.value));
const lines = computed(() => (o.order.data.value?.items ?? []).filter((i) => i.status !== 'voided'));
const count = computed(() => lines.value.length);
const stockTone = (i: MenuItem) => (!i.trackStock ? null : i.stockQty <= 0 ? 'out' : i.reorderLevel !== null && i.stockQty <= i.reorderLevel ? 'low' : null);

const refocus = async () => { await nextTick(); if (fine.value) searchEl.value?.focus(); };
onMounted(refocus);

function addQty(item: MenuItem, qty: number) {
  const same = lines.value.find((l) => l.menuItemId === item.id && l.status === 'pending');
  announce(t('ann.added', { name: localName(item) }));
  if (same) o.setQty.mutate({ line: same, qty: Math.round((same.qty + qty) * 1000) / 1000 });
  else o.add.mutate({ id: uuidv7(), item, modifiers: [], qty });
}
function tap(item: MenuItem) {
  if (isDecimalUnit(item.unit)) qtyFor.value = { item };   // weigh first
  else addQty(item, 1);
  search.value = '';
}
function enter() {
  const v = search.value.trim(); if (!v) return;
  const exact = products.value.find((i) => i.barcode === v);
  const hit = exact ?? results.value[0];
  if (hit) tap(hit); else announce(t('sell.noMatch'));
  search.value = '';
}
const confirmQty = (qty: number) => {
  const q = qtyFor.value; qtyFor.value = null; if (!q) return;
  if (q.line) o.setQty.mutate({ line: q.line, qty }); else addQty(q.item, qty);
  refocus();
};
const editLine = (l: OrderItem) => { const item = products.value.find((i) => i.id === l.menuItemId); if (item) qtyFor.value = { item, line: l }; };

function charge(v: { discountBps: number } = { discountBps: 0 }) {
  (async () => {
    const approval = v.discountBps ? await askApproval() : undefined; if (approval === null) return;
    o.bill.mutate({ hasUnsent: false, discountBps: v.discountBps, serviceCharge: false, approval }, { onSuccess: (inv) => {
      if (o.settings.value.print.autoPrintBill) printBill(inv.id).catch(() => undefined);
      router.replace(`/order/${props.id}/pay`);
    } });
  })();
}
const pickedCustomer = (c: { id: string } | null) => setCustomer.mutate(c?.id ?? null, { onSuccess: () => { pickCustomer.value = false; refocus(); } });

useShortcuts([
  { keys: 'alt+enter', label: 'sc.charge', group: 'sc.g.order', run: () => charge(), when: () => lines.value.length > 0 && !o.bill.isPending.value },
  { keys: 'alt+f', label: 'sc.toSearch', group: 'sc.g.order', run: () => searchEl.value?.focus() },
  { keys: 'alt+n', label: 'sc.newBill', group: 'sc.g.order', run: () => emit('newBill'), when: () => props.mode === 'sale' && lines.value.length > 0 },
]);
usePaletteSource(() => [
  ...products.value.map((i) => ({ id: `item:${i.id}`, label: localName(i), group: 'cp.menu' as const, hint: formatMoney(i.basePricePaise), keywords: `${allNames(i)} ${i.barcode ?? ''}`, run: () => tap(i) })),
  ...(lines.value.length ? [{ id: 'act:charge', label: t('sell.charge'), group: 'cp.actions' as const, hint: '@alt+enter', run: () => charge() }] : []),
]);
</script>

<template>
  <!-- Inside the app shell: 3.5rem is its header. Desktop = products beside the bill; phone = one column with a bill bar above the bottom nav. -->
  <div class="mx-auto grid max-w-[90rem] grid-rows-[auto_1fr] gap-3 px-4 pb-40 pt-4 lg:h-[calc(100dvh-3.5rem-var(--banner-h,0px))] lg:grid-cols-[1fr_26rem] lg:gap-x-6 lg:px-8 lg:pb-6">
    <div class="space-y-3 lg:col-start-1">
      <slot name="top" />
      <label class="relative block"><span class="sr-only">{{ t('sell.search') }}</span>
        <ScanBarcode class="pointer-events-none absolute left-3 top-1/2 size-6 -translate-y-1/2 text-ink-2" aria-hidden="true" />
        <input ref="searchEl" v-model="search" class="field !min-h-14 !pl-12 text-lg" type="search" :placeholder="t(mode === 'job' ? 'job.search' : 'sell.search')" autocomplete="off" enterkeyhint="done" @keydown.enter.prevent="enter" />
      </label>
      <div v-if="bills.length > 1" class="flex gap-2 overflow-x-auto" role="tablist" :aria-label="t('sell.bills')">
        <Btn v-for="(b, n) in bills" :key="b.id" role="tab" :aria-selected="b.id === id" :variant="b.id === id ? 'primary' : 'secondary'" @click="emit('switch', b.id)">{{ t('sell.billN', { n: n + 1 }) }}<template v-if="b.subtotalPaise"> · <Money :paise="b.subtotalPaise" /></template></Btn>
      </div>
    </div>

    <div class="min-h-0 lg:col-start-1 lg:row-start-2 lg:overflow-y-auto" data-menu>
      <p v-if="!search.trim() && quick.length" class="eyebrow mb-2">{{ t('sell.quick') }}</p>
      <ul class="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
        <li v-for="i in shown" :key="i.id">
          <button type="button" data-nav class="card flex min-h-24 w-full flex-col items-start justify-between gap-1 p-3 text-left transition active:scale-[.98]" @click="tap(i); refocus()">
            <span class="line-clamp-2 font-medium leading-snug">{{ localName(i) }}</span>
            <span class="flex w-full items-end justify-between gap-1">
              <span class="num text-sm text-ink-2"><Money :paise="i.basePricePaise" />/{{ i.unit }}</span>
              <Chip v-if="stockTone(i)" :tone="stockTone(i) === 'out' ? 'danger' : 'accent'">{{ t(stockTone(i) === 'out' ? 'sell.out' : 'sell.low') }}</Chip>
            </span>
          </button>
        </li>
      </ul>
      <p v-if="!shown.length" class="p-8 text-center text-ink-2">{{ search.trim() ? t('sell.noMatch') : t('sell.noProducts') }}</p>
      <div v-if="mode === 'sale'" class="mt-4"><Btn @click="emit('newBill')" :disabled="!lines.length"><Plus class="size-5" aria-hidden="true" />{{ t('sell.hold') }}<Kbd keys="alt+n" /></Btn></div>
    </div>

    <aside class="card hidden min-h-0 flex-col p-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex">
      <SellCart v-if="o.order.data.value" :order="o.order.data.value" :lines="lines" :totals="o.totals.value" :charging="o.bill.isPending.value" :charge-label="mode === 'job' ? t('job.bill') : undefined"
        @qty="(l, n) => o.setQty.mutate({ line: l, qty: n })" @edit="editLine" @remove="(l) => o.remove.mutate(l)" @customer="pickCustomer = true" @charge="charge()" @discount="billOpen = true" />
    </aside>

    <button v-if="count" type="button" class="fixed inset-x-4 bottom-[4.75rem] z-20 flex min-h-14 items-center justify-between rounded-card bg-accent px-4 font-semibold text-accent-ink shadow-lg lg:hidden" @click="cartOpen = true">
      <span class="flex items-center gap-2"><ReceiptText class="size-5" aria-hidden="true" />{{ t('order.items', { n: count }) }}</span><Money :paise="o.totals.value?.totalPaise ?? 0" />
    </button>
    <Sheet :open="cartOpen" :title="t('sell.cart')" @close="cartOpen = false">
      <SellCart v-if="o.order.data.value" :order="o.order.data.value" :lines="lines" :totals="o.totals.value" :charging="o.bill.isPending.value"
        @qty="(l, n) => o.setQty.mutate({ line: l, qty: n })" @edit="editLine" @remove="(l) => o.remove.mutate(l)" @customer="pickCustomer = true" @charge="charge()" @discount="billOpen = true" />
    </Sheet>

    <QtySheet :open="!!qtyFor" :name="qtyFor ? localName(qtyFor.item) : ''" :unit="qtyFor?.item.unit ?? 'kg'" :price-paise="qtyFor?.item.basePricePaise ?? 0" :initial="qtyFor?.line?.qty" @close="qtyFor = null; refocus()" @confirm="confirmQty" />
    <CustomerSheet :open="pickCustomer" :current="o.order.data.value?.customerId" @close="pickCustomer = false" @pick="pickedCustomer" />
    <BillSheet v-if="o.order.data.value && o.outlet.data.value" :open="billOpen" :order="o.order.data.value" :outlet="o.outlet.data.value" :unsent="0" :loading="o.bill.isPending.value" @close="billOpen = false" @confirm="(v) => { billOpen = false; charge(v); }" />
  </div>
</template>

<script lang="ts">
import Kbd from '../../shared/ui/Kbd.vue';
export default { components: { Kbd } };
</script>
