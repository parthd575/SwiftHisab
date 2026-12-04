<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Camera, Plus, ReceiptText, ScanBarcode, X } from 'lucide-vue-next';
import { formatMoney, formatQty, isDecimalUnit, roleAtLeast, uuidv7 } from '@pos/shared';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import ItemKey from '../../shared/ui/ItemKey.vue';
import CategoryKeys from '../../shared/ui/CategoryKeys.vue';
import { formatStock } from '../../shared/lib/stock.ts';
import { pictogram } from '../../shared/lib/pictogram.ts';
import { hueOf } from '../../shared/lib/department.ts';
import ConfirmSheet from '../../shared/ui/ConfirmSheet.vue';
import BillSheet from '../order/BillSheet.vue';
import PayPanel from '../billing/PayPanel.vue';
import QtySheet from './QtySheet.vue';
import BillSwitcher from './BillSwitcher.vue';
import BarcodeScanner from '../../shared/ui/BarcodeScanner.vue';
import { findByBarcode } from '../../shared/lib/barcode.ts';
import type { HeldBill } from './bills.ts';
import SellCart from './SellCart.vue';
import PaidSlip from './PaidSlip.vue';
import { useTill } from './till.ts';
import { lastPaid } from '../billing/collect.ts';
import { homePath } from '../../shared/lib/profile.ts';
import CustomerSheet from '../customers/CustomerSheet.vue';
import { useSetOrderCustomer } from '../customers/customers.ts';
import { useOrder } from '../order/actions.ts';
import { approveDiscount, noDiscount, type DiscountChoice } from '../order/discount.ts';
import { useOutletQuery } from '../../shared/api/query.ts';
import type { Menu, MenuItem, OrderItem } from '../../shared/api/types.ts';
import { printBill } from '../../shared/print/print.ts';
import { rank } from '../../shared/lib/keys.ts';
import { vRoving } from '../../shared/lib/roving.ts';
import { useMedia } from '../../shared/lib/media.ts';
import { announce, usePaletteSource, useShortcuts } from '../../shared/lib/shortcuts.ts';
import { allNames, localName, t } from '../../shared/i18n/index.ts';
import { toast } from '../../shared/lib/toast.ts';
import { role } from '../../shared/lib/session.ts';
import { currentInvoice } from '../../shared/lib/invoice.ts';

/** One counter bill: find or scan a product, it lands on the bill. Barcode scanners type the code and press Enter, so Enter on the search box does the right thing. */
const props = withDefaults(defineProps<{ id: string; bills?: HeldBill[]; mode?: 'sale' | 'job' }>(), { bills: () => [], mode: 'sale' });
const emit = defineEmits<{ newBill: []; switch: [id: string] }>();
const router = useRouter();
// One cashier usually owns the bill on screen; this device's own changes refresh it straight away, so a slow poll only catches edits from another till.
const o = useOrder(() => props.id, { live: 30_000 });
const setCustomer = useSetOrderCustomer(() => props.id);
const menu = useOutletQuery<Menu>(() => '/menu', { stale: 5 * 60_000 });
const search = ref(''), searchEl = ref<HTMLInputElement>(), fine = useMedia('(pointer: fine)');
// Phones and tablets get a camera button; a counter computer has its own barcode scanner, which types into the search box.
const handheld = useMedia('(pointer: coarse), (max-width: 1023px)'), scanning = ref(false), scanned = ref<{ ok: boolean; text: string } | null>(null);
const qtyFor = ref<{ item: MenuItem; line?: OrderItem } | null>(null), pickCustomer = ref(false), billOpen = ref(false), cartOpen = ref(false);

const products = computed(() => [...(menu.data.value?.categories.flatMap((c) => c.items) ?? []), ...(menu.data.value?.uncategorized ?? [])].filter((i) => i.isAvailable));
// With no search typed, every product is shown: pinned and most-sold ones first, then the rest in menu order.
const quick = computed(() => {
  const pop = menu.data.value?.popular ?? [];
  const ranked = [...products.value.filter((i) => i.isFavourite), ...pop.map((id) => products.value.find((i) => i.id === id)).filter((i): i is MenuItem => !!i)];
  return [...new Map([...ranked, ...products.value].map((i) => [i.id, i])).values()];
});
const results = computed(() => rank(products.value, search.value, (i) => `${allNames(i)} ${i.barcode ?? ''}`).slice(0, 40));
const cat = ref('all');
const cats = computed(() => (menu.data.value?.categories ?? []).filter((c) => c.items.some((i) => i.isAvailable)));
const shown = computed(() => (search.value.trim() ? results.value : quick.value.filter((i) => cat.value === 'all' || i.categoryId === cat.value)));
const lines = computed(() => (o.order.data.value?.items ?? []).filter((i) => i.status !== 'voided'));
const count = computed(() => lines.value.length);
/** On-hand quantity of each tracked product, so the cart can warn when a line goes past it (only possible when the owner allows selling below zero). */
const onHand = computed(() => new Map(products.value.filter((i) => i.trackStock).map((i) => [i.id, i.stockQty])));
const onBill = computed(() => lines.value.reduce((m, l) => m.set(l.menuItemId, (m.get(l.menuItemId) ?? 0) + l.qty), new Map<string, number>()));
/** How full the shelf is: the bar reaches the right edge at three times the warning level. */
const fill = (i: MenuItem) => (i.trackStock && i.reorderLevel ? Math.max(0, Math.min(1, i.stockQty / (i.reorderLevel * 3))) : null);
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
  if (billed.value) {
    if (canEdit.value) reopenThen(() => tap(item));   // no question: picking a product is the intent to edit; it goes on once the bill is open again
    else toast(t('sell.billed'), 'info');
    return;
  }
  if (isDecimalUnit(item.unit)) qtyFor.value = { item };   // weigh first
  else addQty(item, 1);
  lastPaid.value = null; // the next sale has begun
  search.value = '';
}
function enter() {
  const v = search.value.trim(); if (!v) return;
  const exact = findByBarcode(products.value, v);
  const hit = exact ?? results.value[0];
  if (hit) tap(hit); else announce(t('sell.noMatch'));
  search.value = '';
}
function openScanner() { scanned.value = null; scanning.value = true; }
function onCode(code: string) {
  const item = findByBarcode(products.value, code);
  if (!item) { scanned.value = { ok: false, text: t('scan.unknown', { code }) }; return; }
  // Weighing, or reopening an issued bill, needs the screen back.
  if (billed.value || isDecimalUnit(item.unit)) scanning.value = false;
  else scanned.value = { ok: true, text: t('ann.added', { name: localName(item) }) };
  tap(item);
}
const confirmQty = (qty: number) => {
  const q = qtyFor.value; qtyFor.value = null; if (!q) return;
  if (q.line) o.setQty.mutate({ line: q.line, qty }); else addQty(q.item, qty);
  refocus();
};
const editLine = (l: OrderItem) => { const item = products.value.find((i) => i.id === l.menuItemId); if (item) qtyFor.value = { item, line: l }; };

const billed = computed(() => o.order.data.value?.status === 'billed');
const isOwner = computed(() => role() === 'owner');   // only the owner may change the discount on a bill that is already issued
// An admin or manager may take an issued bill back to editing (items change, a new bill replaces it). Others collect payment only.
const canEdit = computed(() => props.mode === 'sale' && !!role() && roleAtLeast(role()!, 'manager'));
const editing = ref<{ then?: () => void } | null>(null);
const billNumber = computed(() => currentInvoice(o.order.data.value?.invoices ?? [])?.number ?? '');
function askEdit(then?: () => void) { editing.value = { then }; }
// Products tapped while the bill is being reopened wait here and are all added once it is open (a second mutate would drop the first's callback).
let afterReopen: (() => void)[] = [];
function reopenThen(then?: () => void) {
  if (then) afterReopen.push(then);
  if (o.reopen.isPending.value) return;
  const number = billNumber.value;
  o.reopen.mutate(undefined, {
    onSuccess: () => { editing.value = null; toast(t('sell.editBill') + ' · ' + number, 'ok'); const run = afterReopen; afterReopen = []; run.forEach((f) => f()); refocus(); },
    onError: () => { afterReopen = []; },
  });
}
function confirmEdit() { reopenThen(editing.value?.then); }
const billedDiscount = computed(() => currentInvoice(o.order.data.value?.invoices ?? [])?.discountPaise ?? 0);
const billedTotal = computed(() => (billed.value ? currentInvoice(o.order.data.value?.invoices ?? [])?.totalPaise : undefined));
/** Issues the bill. Resolves to null when it was refused or the manager's approval was cancelled. */
async function issue(v: DiscountChoice = noDiscount) {
  const approval = await approveDiscount(v); if (approval === null) return null;
  const autoPrint = o.settings.value.print.autoPrintBill;
  const inv = await o.bill.mutateAsync({ hasUnsent: false, discountBps: v.discountBps, discountPaise: v.discountPaise, serviceCharge: false, approval }).catch(() => null);
  if (inv && 'id' in inv && inv.id && autoPrint) printBill(inv.id).catch(() => undefined);
  return inv;
}
// The sell screen moves on to the next bill by itself once this one leaves the open list; a paid job goes back to the board.
const actionsOpen = ref(false); // an issued bill: print, change discount, cancel
function actionsDone() { actionsOpen.value = false; cartOpen.value = false; if (props.mode === 'job') router.replace(homePath()); }
const till = useTill(o, () => props.id, { issue: () => issue(), chooseCustomer: () => { pickCustomer.value = true; }, done: () => { cartOpen.value = false; if (props.mode === 'job') router.replace(homePath()); else refocus(); } });
function sheetConfirm(v: DiscountChoice & { serviceCharge: boolean; reason?: string }) {
  if (!billed.value) { billOpen.value = false; void issue(v); return; } // the bill then shows its discounted total, ready to be paid
  // Issued bill, owner changing the discount: no PIN (the owner is the authority); the server cancels the old bill and issues a new one.
  o.rediscount.mutate({ discountBps: v.discountBps, discountPaise: v.discountPaise, reason: v.reason ?? '' }, { onSuccess: (r) => { billOpen.value = false; toast(t('bill.changed', { number: r.invoice.number })); } });
}
const linkCustomer = (id: string | null) => setCustomer.mutate(id, { onSuccess: () => { pickCustomer.value = false; refocus(); } });
// On an issued bill an admin or manager gets it re-issued, so the new bill prints the customer. A cashier only links the customer
// (enough for credit); the bill already printed stays as it is.
const pickedCustomer = (c: { id: string } | null) => {
  if (billed.value && canEdit.value) { pickCustomer.value = false; reopenThen(() => linkCustomer(c?.id ?? null)); }
  else linkCustomer(c?.id ?? null);
};

useShortcuts([
  { keys: 'alt+enter', label: 'sc.charge', group: 'sc.g.order', run: () => { void till.take(); }, when: () => lines.value.length > 0 && !till.busy },
  { keys: 'alt+m', label: 'sc.payMethod', group: 'sc.g.order', run: () => till.nextMethod(), when: () => lines.value.length > 0 && !till.busy && till.canCollect },
  { keys: 'alt+f', label: 'sc.toSearch', group: 'sc.g.order', run: () => searchEl.value?.focus() },
  { keys: 'alt+n', label: 'sc.newBill', group: 'sc.g.order', run: () => emit('newBill'), when: () => props.mode === 'sale' && lines.value.length > 0 },
]);
usePaletteSource(() => [
  ...products.value.map((i) => ({ id: `item:${i.id}`, label: localName(i), group: 'cp.addTo' as const, hint: formatMoney(i.basePricePaise), keywords: `${allNames(i)} ${i.barcode ?? ''}`, run: () => tap(i) })),
  ...(lines.value.length ? [{ id: 'act:charge', label: t('sell.charge'), group: 'cp.actions' as const, hint: '@alt+enter', run: () => { void till.take(); } }] : []),
]);
</script>

<template>
  <!-- Inside the app shell: 3.5rem is its header. Desktop = products beside the bill; phone = one column with a bill bar above the bottom nav. -->
  <div data-full class="grid grid-rows-[auto_1fr] gap-3 px-4 pb-40 pt-4 lg:h-[calc(100dvh-3.5rem-var(--banner-h,0px))] lg:grid-cols-[1fr_24rem] lg:gap-0 lg:p-0 xl:grid-cols-[1fr_26rem]">
    <div class="min-w-0 space-y-3 lg:col-start-1 lg:max-h-[60dvh] lg:overflow-y-auto lg:px-5 lg:pb-4 lg:pt-4">
      <slot name="top" />
      <div v-if="mode === 'sale' && lastPaid" class="lg:hidden"><PaidSlip compact /></div>
      <!-- Search is the main action: large, with its own clear button and (desktop) its shortcut. -->
      <label class="relative block"><span class="sr-only">{{ t('sell.search') }}</span>
        <ScanBarcode class="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-ink-2" aria-hidden="true" />
        <input ref="searchEl" v-model="search" class="field !min-h-14 !rounded-card !pl-13 !pr-14 text-lg [&::-webkit-search-cancel-button]:appearance-none" type="search"
          :placeholder="t(mode === 'job' ? 'job.search' : 'sell.search')" autocomplete="off" enterkeyhint="done" @keydown.enter.exact.prevent="enter" @keydown.esc="search && ($event.stopPropagation(), (search = ''))" />
        <span class="absolute right-2 top-1/2 flex -translate-y-1/2 items-center">
          <button v-if="search" type="button" class="grid size-10 place-items-center rounded-ctl text-ink-2 hover:bg-sunk hover:text-ink" :aria-label="t('sell.clearSearch')" @click="search = ''; refocus()"><X class="size-5" aria-hidden="true" /></button>
          <button v-else-if="handheld" type="button" class="grid size-11 place-items-center rounded-ctl bg-accent-soft text-accent-strong active:scale-95" :aria-label="t('scan.open')" :title="t('scan.open')" @click.prevent="openScanner"><Camera class="size-6" aria-hidden="true" /></button>
          <span v-else class="pr-2"><Kbd keys="alt+f" /></span>
        </span>
      </label>
      <!-- Held bills: a quiet bar (secondary to search) with the switcher and "new bill" side by side. -->
      <div v-if="bills.length > 1" class="flex items-stretch gap-2">
        <div class="min-w-0 flex-1">
          <BillSwitcher :bills="bills" :current="id" :can-hold="!!lines.length" :timezone="o.outlet.data.value?.timezone" @switch="(v) => emit('switch', v)" @hold="emit('newBill')" />
        </div>
        <Btn class="shrink-0 lg:!hidden" :disabled="!lines.length" :title="t('sell.hold')" @click="emit('newBill')"><Plus class="size-5" aria-hidden="true" /><span class="max-sm:sr-only">{{ t('sell.hold') }}</span><Kbd keys="alt+n" /></Btn>
      </div>
      <CategoryKeys v-if="cats.length > 1" v-model="cat" :categories="cats" class="-mx-4 px-4 lg:mx-0 lg:px-0" />
    </div>

    <div v-roving="'[data-nav]'" class="min-h-0 lg:col-start-1 lg:row-start-2 lg:overflow-y-auto lg:px-5 lg:pb-5" data-menu>
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(10.25rem,1fr))] gap-2.5">
        <ItemKey v-for="i in shown" :key="i.id" :name="localName(i)" :icon="pictogram(i.name, cats.find((c) => c.id === i.categoryId)?.name, i.kind)" :paise="i.basePricePaise" :unit="i.unit" :hue="hueOf(cats, i.categoryId)" :count="onBill.get(i.id) ? formatQty(onBill.get(i.id)!) : undefined" :faded="stockTone(i) === 'out'" @press="tap(i); refocus()">
          <!-- Current stock: the number for an answer, the bar for a glance. -->
          <template v-if="i.trackStock" #note><span class="num shrink-0 text-sm font-semibold" :class="stockTone(i) === 'out' ? 'text-danger' : stockTone(i) === 'low' ? 'text-accent-strong' : 'text-ink'">{{ stockTone(i) === 'out' ? t('sell.out') : `${stockTone(i) === 'low' ? `${t('sell.low')} ` : ''}${formatStock(i.stockQty)} ${i.unit}` }}</span></template>
          <template v-if="i.trackStock" #foot><span class="block h-1 w-full shrink-0 overflow-hidden rounded-full bg-sunk" :class="fill(i) === null && 'invisible'" aria-hidden="true"><span class="block h-full rounded-full" :class="stockTone(i) === 'out' ? 'bg-danger' : stockTone(i) === 'low' ? 'bg-accent' : 'bg-ink-2/40'" :style="{ width: `${(fill(i) ?? 0) * 100}%` }" /></span></template>
        </ItemKey>
      </ul>
      <p v-if="!shown.length" class="p-8 text-center text-ink-2">{{ search.trim() ? t('sell.noMatch') : t('sell.noProducts') }}</p>
      <div v-if="mode === 'sale' && bills.length <= 1" class="mt-4 lg:hidden"><Btn @click="emit('newBill')" :disabled="!lines.length"><Plus class="size-5" aria-hidden="true" />{{ t('sell.hold') }}<Kbd keys="alt+n" /></Btn></div>
    </div>

    <aside class="hidden min-h-0 flex-col border-l border-line bg-surface p-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex">
      <SellCart v-if="o.order.data.value" :order="o.order.data.value" :lines="lines" :totals="o.totals.value" :inclusive="o.outlet.data.value?.pricesIncludeTax" :till="till" :charging="o.bill.isPending.value" :billed="billed" :owner="isOwner" :can-edit="canEdit" :hold="mode === 'sale'" :on-hand="onHand"
        @qty="(l, n) => o.setQty.mutate({ line: l, qty: n })" @edit="editLine" @remove="(l) => o.remove.mutate(l)" @customer="pickCustomer = true" @issue="issue()" @actions="actionsOpen = true" @discount="billOpen = true" @reopen="askEdit()" @hold="emit('newBill')" />
    </aside>

    <button v-if="count" type="button" class="rise fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex min-h-16 translate-y-[var(--nav-shift,0px)] items-center justify-between rounded-ctl bg-accent px-4 font-semibold text-accent-ink shadow-lg lg:hidden" @click="cartOpen = true">
      <span class="flex items-center gap-2"><ReceiptText class="size-5" aria-hidden="true" />{{ t(count === 1 ? 'order.item1' : 'order.items', { n: count }) }}</span><Money :paise="billedTotal ?? o.totals.value?.totalPaise ?? 0" />
    </button>
    <Sheet :open="cartOpen" :title="t('sell.cart')" @close="cartOpen = false">
      <SellCart v-if="o.order.data.value" :order="o.order.data.value" :lines="lines" :totals="o.totals.value" :inclusive="o.outlet.data.value?.pricesIncludeTax" :till="till" :charging="o.bill.isPending.value" :billed="billed" :owner="isOwner" :can-edit="canEdit" :hold="mode === 'sale'" :on-hand="onHand"
        @qty="(l, n) => o.setQty.mutate({ line: l, qty: n })" @edit="editLine" @remove="(l) => o.remove.mutate(l)" @customer="pickCustomer = true" @issue="issue()" @actions="actionsOpen = true" @discount="billOpen = true" @reopen="askEdit()" @hold="emit('newBill')" />
    </Sheet>

    <BarcodeScanner :open="scanning" :result="scanned" @close="scanning = false; refocus()" @code="onCode">
      <p v-if="count" class="flex items-center justify-between rounded-ctl bg-sunk px-3 py-2"><span>{{ t(count === 1 ? 'order.item1' : 'order.items', { n: count }) }}</span><Money :paise="billedTotal ?? o.totals.value?.totalPaise ?? 0" class="font-bold" /></p>
    </BarcodeScanner>
    <QtySheet :open="!!qtyFor" :name="qtyFor ? localName(qtyFor.item) : ''" :unit="qtyFor?.item.unit ?? 'kg'" :price-paise="qtyFor?.item.basePricePaise ?? 0" :initial="qtyFor?.line?.qty" @close="qtyFor = null; refocus()" @confirm="confirmQty" />
    <CustomerSheet :open="pickCustomer" :current="o.order.data.value?.customerId" @close="pickCustomer = false" @pick="pickedCustomer" />
    <ConfirmSheet :open="!!editing" :title="t('sell.editAsk', { number: billNumber })" :message="t('sell.editBody', { number: billNumber })" :confirm-label="t('sell.editBill')"
      :busy="o.reopen.isPending.value" @close="editing = null" @confirm="confirmEdit" />
    <Sheet :open="actionsOpen" :title="t('pay.actions')" @close="actionsOpen = false">
      <PayPanel :id="id" actions-only @next="actionsDone" />
    </Sheet>
    <BillSheet v-if="o.order.data.value && o.outlet.data.value" :open="billOpen" :order="o.order.data.value" :outlet="o.outlet.data.value" :unsent="0" :loading="o.bill.isPending.value || o.rediscount.isPending.value" :change="billed" :current-discount-paise="billedDiscount" @close="billOpen = false" @confirm="sheetConfirm" />
  </div>
</template>

<script lang="ts">
import Kbd from '../../shared/ui/Kbd.vue';
export default { components: { Kbd } };
</script>
