<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Check, ChevronUp, Users } from 'lucide-vue-next';
import { uuidv7 } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import TableSheet from './TableSheet.vue';
import ConfirmSheet from '../../shared/ui/ConfirmSheet.vue';
import { toast } from '../../shared/lib/toast.ts';
import MenuPane from './MenuPane.vue';
import TicketPane from './TicketPane.vue';
import ModifierSheet from './ModifierSheet.vue';
import ReasonSheet from './ReasonSheet.vue';
import BillSheet from './BillSheet.vue';
import { useOrder } from './actions.ts';
import { approveDiscount, type DiscountChoice } from './discount.ts';
import { groupsOf, jainDefaults, missingRequired, signature } from './model.ts';
import { useOutletQuery } from '../../shared/api/query.ts';
import type { Menu, MenuItem, Modifier, OrderItem, TableRow } from '../../shared/api/types.ts';
import { askApproval } from '../../shared/lib/approval.ts';
import { printBill } from '../../shared/print/print.ts';
import { allNames, localName, t } from '../../shared/i18n/index.ts';
import { announce, useBackKey, usePaletteSource, useShortcuts } from '../../shared/lib/shortcuts.ts';
import { focusFirst } from '../../shared/lib/roving.ts';
import { formatMoney } from '@pos/shared';
import Kbd from '../../shared/ui/Kbd.vue';

const props = defineProps<{ id: string }>();
const router = useRouter();
const o = useOrder(() => props.id);
const menu = useOutletQuery<Menu>(() => '/menu', { stale: 5 * 60_000 });

const jain = ref(localStorage.getItem(`pos.jain.${props.id}`) === '1');
watch(jain, (v) => localStorage.setItem(`pos.jain.${props.id}`, v ? '1' : '0'));
const ticketOpen = ref(false);
const billOpen = ref(false);
const customising = ref<{ item: MenuItem; initial: Modifier[] } | null>(null);
const voiding = ref<OrderItem | null>(null);
const cancelling = ref(false);
const closing = ref(false);
const tableOpen = ref(false);
const merging = ref<TableRow[] | null>(null);

const lines = computed(() => (o.order.data.value?.items ?? []).filter((i) => i.status !== 'voided'));
const unsent = computed(() => lines.value.filter((i) => i.status === 'pending').length);
const counts = computed(() => lines.value.reduce((m, l) => m.set(l.menuItemId, (m.get(l.menuItemId) ?? 0) + l.qty), new Map<string, number>()));
const groups = computed(() => menu.data.value?.modifierGroups ?? []);
const defaultsFor = (i: MenuItem) => (jain.value ? jainDefaults(i, groups.value) : []);
const sigOf = (i: MenuItem, mods: Modifier[], note: string | null = null) => signature(i.id, mods.map((m) => m.id), note);
const plainOf = (i: MenuItem) => lines.value.find((l) => l.status === 'pending' && signature(l.menuItemId, l.modifiers.map((m) => m.id), l.note) === sigOf(i, defaultsFor(i)));

function commit(item: MenuItem, mods: Modifier[], note = '') {
  announce(t('ann.added', { name: localName(item) }));
  const same = lines.value.find((l) => l.status === 'pending' && signature(l.menuItemId, l.modifiers.map((m) => m.id), l.note) === sigOf(item, mods, note || null));
  if (same) o.setQty.mutate({ line: same, qty: same.qty + 1 });
  else o.add.mutate({ id: uuidv7(), item, modifiers: mods, qty: 1, note: note || undefined });
}
function tap(item: MenuItem) {
  const d = defaultsFor(item);
  if (missingRequired(item, groups.value, d)) customising.value = { item, initial: d };
  else commit(item, d);
}
const customise = (item: MenuItem) => { customising.value = { item, initial: defaultsFor(item) }; };

async function voidSent(reason: string) {
  const line = voiding.value; voiding.value = null; cancelling.value = false;
  if (!line) return;
  const approval = await askApproval(); if (approval === null) return;
  o.voidSent.mutate({ line, reason, approval });
}
// An empty order has nothing to approve or reason about: free the table (straight to vacant, no cleaning) and go back to the floor.
function closeTable() {
  const name = o.order.data.value?.table?.name ?? '';
  o.cancel.mutate({ reason: 'Table closed, no order placed' }, { onSuccess: () => { closing.value = false; toast(t('tbl.closed', { name })); router.replace('/floor'); } });
}
const moveTo = (x: TableRow) => o.shift.mutate(x.id, { onSuccess: () => { tableOpen.value = false; toast(t('tbl.moved', { name: x.name })); } });
const doMerge = () => merging.value && o.merge.mutate(merging.value.map((x) => x.activeOrderId!), { onSuccess: () => { merging.value = null; toast(t('tbl.merged')); } });
async function cancelOrder(reason: string) {
  cancelling.value = false;
  const approval = await askApproval(); if (approval === null) return;
  o.cancel.mutate({ reason, approval }, { onSuccess: () => router.replace('/floor') });
}
function generate(v: DiscountChoice & { serviceCharge: boolean }) {
  // Discounts are a leakage vector: presets need a manager (staff enter a manager PIN); a custom one is manager/owner only and a manager confirms with their own PIN.
  (async () => {
    const approval = await approveDiscount(v); if (approval === null) return;
    o.bill.mutate({ ...v, hasUnsent: unsent.value > 0, approval }, { onSuccess: (inv) => {
      if ('id' in inv && inv.id && o.settings.value.print.autoPrintBill) printBill(inv.id, o.order.data.value?.table?.name).catch(() => undefined);
      router.replace(`/order/${props.id}/pay`);
    } });
  })();
}

// Keyboard: everything the cashier does with a mouse, minus the mouse. Guards mirror the buttons they replace.
const isOpen = () => o.order.data.value?.status === 'open';
const canSend = () => isOpen() && unsent.value > 0 && !o.fire.isPending.value;
const canBill = () => isOpen() && lines.value.length > 0;
const canCollect = () => o.order.data.value?.status === 'billed';
useShortcuts([
  { keys: 'alt+enter', label: 'sc.send', group: 'sc.g.order', run: () => o.fire.mutate(), when: canSend },
  { keys: 'alt+b', label: 'sc.bill', group: 'sc.g.order', run: () => { billOpen.value = true; }, when: canBill },
  { keys: 'alt+c', label: 'sc.collect', group: 'sc.g.order', run: () => { router.push(`/order/${props.id}/pay`); }, when: canCollect },
  { keys: 'alt+m', label: 'sc.toMenu', group: 'sc.g.order', run: () => focusFirst('[data-menu] [data-nav]') },
  { keys: 'alt+t', label: 'sc.toTicket', group: 'sc.g.order', run: () => focusFirst('[data-ticket] [data-nav]') },
  // Handled on the focused row/line itself; registered here so the cheat-sheet lists them.
  { keys: '+', label: 'sc.lineAdd', group: 'sc.g.order', run: () => undefined, when: isOpen },
  { keys: '-', label: 'sc.lineSub', group: 'sc.g.order', run: () => undefined, when: isOpen },
  { keys: 'delete', label: 'sc.lineDelete', group: 'sc.g.order', run: () => undefined, when: isOpen },
]);
useBackKey(() => router.push('/floor'), 'sc.g.order');
// "/" finds any dish and adds it; also exposes the same actions as the buttons.
usePaletteSource(() => [
  ...(isOpen() ? [...(menu.data.value?.categories.flatMap((c) => c.items) ?? []), ...(menu.data.value?.uncategorized ?? [])].filter((i) => i.isAvailable).map((i) => ({
    id: `item:${i.id}`, label: localName(i), group: 'cp.addTo' as const, hint: formatMoney(i.basePricePaise), keywords: allNames(i), run: () => tap(i),
  })) : []),
  ...(isOpen() && o.order.data.value?.table ? [{ id: 'act:table', label: t('tbl.options'), group: 'cp.actions' as const, run: () => { tableOpen.value = true; } }] : []),
  ...(isOpen() && o.order.data.value?.table && !lines.value.length ? [{ id: 'act:close', label: t('tbl.close'), group: 'cp.actions' as const, run: () => { closing.value = true; } }] : []),
  ...(canSend() ? [{ id: 'act:send', label: t('order.send'), group: 'cp.actions' as const, hint: '@alt+enter', run: () => o.fire.mutate() }] : []),
  ...(canBill() ? [{ id: 'act:bill', label: t('bill.review'), group: 'cp.actions' as const, hint: '@alt+b', run: () => { billOpen.value = true; } }] : []),
  ...(canCollect() ? [{ id: 'act:pay', label: t('sc.collect'), group: 'cp.actions' as const, hint: '@alt+c', run: () => { router.push(`/order/${props.id}/pay`); } }] : []),
]);
const title = computed(() => o.order.data.value?.table?.name ?? t('order.takeaway'));
</script>

<template>
  <div data-full class="flex h-[calc(100dvh-var(--banner-h,0px))] flex-col">
    <header class="border-b border-line bg-surface flex items-center gap-2 px-2 py-1.5">
      <Btn variant="ghost" :aria-label="t('common.back')" @click="router.push('/floor')"><ArrowLeft class="size-6" aria-hidden="true" /></Btn>
      <h1 class="min-w-0 flex-1 truncate text-2xl font-bold">{{ title }}</h1>
      <Btn v-if="o.order.data.value?.table && o.order.data.value.status === 'open'" class="!min-h-11 shrink-0 num" :title="t('tbl.options')" :aria-label="t('tbl.options')" @click="tableOpen = true"><Users class="size-5" aria-hidden="true" />{{ o.order.data.value.pax ?? '–' }}</Btn>
      <Chip v-else-if="o.order.data.value?.pax" tone="neutral" :icon="Users">{{ o.order.data.value.pax }}</Chip>
      <Btn :variant="jain ? 'selected' : 'secondary'" :aria-pressed="jain" class="!min-h-11 shrink-0" @click="jain = !jain">
        <Check v-if="jain" class="size-5" aria-hidden="true" />{{ t('order.jain') }}
      </Btn>
    </header>

    <div v-if="o.order.data.value && o.order.data.value.status !== 'open'" class="flex items-center justify-between gap-3 bg-info-soft px-4 py-2 text-info">
      <span>{{ o.order.data.value.status === 'billed' ? t('err.order_not_open') : o.order.data.value.status }}</span>
      <Btn v-if="o.order.data.value.status === 'billed'" variant="pay" class="!min-h-11 md:!hidden" @click="router.push(`/order/${id}/pay`)">{{ t('pay.title') }}</Btn>
    </div>

    <div class="flex min-h-0 flex-1">
      <main class="min-w-0 flex-1 overflow-y-auto px-4 pb-24 md:pb-4">
        <AsyncState :q="menu" :is-empty="(m) => !m.categories.length && !m.uncategorized.length" :empty="t('floor.empty')">
          <template #default="{ data }">
            <MenuPane :menu="data" :counts="counts" :plain-of="plainOf" @add="tap" @customise="customise"
              @qty="(l, n) => o.setQty.mutate({ line: l, qty: n })" @remove="(l) => o.remove.mutate(l)" />
          </template>
        </AsyncState>
      </main>
      <aside v-if="o.order.data.value" class="hidden w-80 shrink-0 border-l border-line bg-surface p-4 md:block lg:w-96 xl:w-[26rem]">
        <TicketPane :order="o.order.data.value" :total-paise="o.totals.value?.totalPaise ?? 0" :subtotal-paise="o.totals.value?.grossPaise" :tax-paise="(o.totals.value?.cgstPaise ?? 0) + (o.totals.value?.sgstPaise ?? 0)" :inclusive="o.outlet.data.value?.pricesIncludeTax" :firing="o.fire.isPending.value"
          @qty="(l, n) => o.setQty.mutate({ line: l, qty: n })" @remove="(l) => o.remove.mutate(l)" @void="(l) => (voiding = l)"
          @send="o.fire.mutate()" @bill="billOpen = true" @cancel="cancelling = true" @close-table="closing = true" @collect="router.push(`/order/${id}/pay`)" />
      </aside>
    </div>

    <button v-if="o.order.data.value" class="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex min-h-16 items-center justify-between rounded-ctl bg-accent px-4 text-accent-ink shadow-lg md:hidden" @click="ticketOpen = true">
      <span class="font-semibold">{{ t(lines.reduce((a, l) => a + l.qty, 0) === 1 ? 'order.item1' : 'order.items', { n: lines.reduce((a, l) => a + l.qty, 0) }) }}<span v-if="unsent" class="ml-2 rounded-ctl bg-accent-ink/20 px-2 text-sm">{{ unsent }} {{ t('order.notSent').toLowerCase() }}</span></span>
      <span class="flex items-center gap-2 text-2xl font-bold"><Money :paise="o.totals.value?.totalPaise ?? 0" /><ChevronUp class="size-5" aria-hidden="true" /></span>
    </button>

    <Sheet :open="ticketOpen" :title="t('order.ticket')" @close="ticketOpen = false">
      <div class="h-[70dvh]">
        <TicketPane v-if="o.order.data.value" :order="o.order.data.value" :total-paise="o.totals.value?.totalPaise ?? 0" :subtotal-paise="o.totals.value?.grossPaise" :tax-paise="(o.totals.value?.cgstPaise ?? 0) + (o.totals.value?.sgstPaise ?? 0)" :inclusive="o.outlet.data.value?.pricesIncludeTax" :firing="o.fire.isPending.value"
          @qty="(l, n) => o.setQty.mutate({ line: l, qty: n })" @remove="(l) => o.remove.mutate(l)" @void="(l) => (voiding = l)"
          @send="o.fire.mutate(undefined, { onSuccess: () => (ticketOpen = false) })" @bill="billOpen = true; ticketOpen = false" @cancel="cancelling = true; ticketOpen = false" @close-table="closing = true; ticketOpen = false" @collect="router.push(`/order/${id}/pay`)" />
      </div>
    </Sheet>

    <ModifierSheet :item="customising?.item ?? null" :groups="customising ? groupsOf(customising.item, groups) : []" :initial="customising?.initial ?? []"
      @close="customising = null" @add="(v) => { commit(customising!.item, v.modifiers, v.note); customising = null; }" />
    <TableSheet v-if="o.order.data.value" :open="tableOpen" :order="o.order.data.value" :busy="o.setPax.isPending.value" @close="tableOpen = false"
      @pax="(n) => o.setPax.mutate(n, { onSuccess: () => { tableOpen = false; toast(t('tbl.guestsSaved')); } })" @shift="moveTo" @merge="(xs) => { merging = xs; tableOpen = false; }" />
    <ConfirmSheet :open="!!merging" :title="t('tbl.mergeDo', { n: merging?.length ?? 0 })" :message="merging?.map((x) => x.name).join(', ') ?? ''" :confirm-label="t('tbl.merge')" :busy="o.merge.isPending.value" @close="merging = null" @confirm="doMerge" />
    <ConfirmSheet :open="closing" :title="t('tbl.closeTitle', { name: title })" :message="t('tbl.closeBody')" :confirm-label="t('tbl.closeNow')" :busy="o.cancel.isPending.value" @close="closing = false" @confirm="closeTable" />
    <ReasonSheet :open="!!voiding" :title="t('order.void')" @close="voiding = null" @pick="voidSent" />
    <ReasonSheet :open="cancelling" :title="t('order.cancel')" @close="cancelling = false" @pick="cancelOrder" />
    <BillSheet v-if="o.order.data.value && o.outlet.data.value" :open="billOpen" :order="o.order.data.value" :outlet="o.outlet.data.value" :unsent="unsent"
      :loading="o.bill.isPending.value" @close="billOpen = false" @confirm="generate" />
  </div>
</template>
