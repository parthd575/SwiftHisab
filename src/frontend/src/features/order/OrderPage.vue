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
import MenuPane from './MenuPane.vue';
import TicketPane from './TicketPane.vue';
import ModifierSheet from './ModifierSheet.vue';
import ReasonSheet from './ReasonSheet.vue';
import BillSheet from './BillSheet.vue';
import { useOrder } from './actions.ts';
import { groupsOf, jainDefaults, missingRequired, signature } from './model.ts';
import { useOutletQuery } from '../../shared/api/query.ts';
import type { Menu, MenuItem, Modifier, OrderItem } from '../../shared/api/types.ts';
import { askApproval } from '../../shared/lib/approval.ts';
import { printBill } from '../../shared/print/print.ts';
import { t } from '../../shared/i18n/index.ts';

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

const lines = computed(() => (o.order.data.value?.items ?? []).filter((i) => i.status !== 'voided'));
const unsent = computed(() => lines.value.filter((i) => i.status === 'pending').length);
const counts = computed(() => lines.value.reduce((m, l) => m.set(l.menuItemId, (m.get(l.menuItemId) ?? 0) + l.qty), new Map<string, number>()));
const groups = computed(() => menu.data.value?.modifierGroups ?? []);
const defaultsFor = (i: MenuItem) => (jain.value ? jainDefaults(i, groups.value) : []);
const sigOf = (i: MenuItem, mods: Modifier[], note: string | null = null) => signature(i.id, mods.map((m) => m.id), note);
const plainOf = (i: MenuItem) => lines.value.find((l) => l.status === 'pending' && signature(l.menuItemId, l.modifiers.map((m) => m.id), l.note) === sigOf(i, defaultsFor(i)));

function commit(item: MenuItem, mods: Modifier[], note = '') {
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
async function cancelOrder(reason: string) {
  cancelling.value = false;
  const approval = await askApproval(); if (approval === null) return;
  o.cancel.mutate({ reason, approval }, { onSuccess: () => router.replace('/floor') });
}
function generate(v: { discountBps: number; serviceCharge: boolean }) {
  // Discounts are a leakage vector: non-managers need a manager PIN, managers approve themselves.
  (async () => {
    const approval = v.discountBps ? await askApproval() : undefined; if (approval === null) return;
    o.bill.mutate({ ...v, hasUnsent: unsent.value > 0, approval }, { onSuccess: (inv) => {
      if (o.settings.value.print.autoPrintBill) printBill(inv.id, o.order.data.value?.table?.name).catch(() => undefined);
      router.replace(`/order/${props.id}/pay`);
    } });
  })();
}
const title = computed(() => o.order.data.value?.table?.name ?? t('order.takeaway'));
</script>

<template>
  <div class="flex h-dvh flex-col">
    <header class="flex items-center gap-2 border-b border-line bg-surface px-2 py-1.5">
      <Btn variant="ghost" :aria-label="t('common.back')" @click="router.push('/floor')"><ArrowLeft class="size-6" aria-hidden="true" /></Btn>
      <h1 class="min-w-0 flex-1 truncate text-lg font-bold">{{ title }}</h1>
      <Chip v-if="o.order.data.value?.pax" tone="neutral" :icon="Users">{{ o.order.data.value.pax }}</Chip>
      <Btn :variant="jain ? 'primary' : 'secondary'" :aria-pressed="jain" class="!min-h-11 shrink-0" @click="jain = !jain">
        <Check v-if="jain" class="size-5" aria-hidden="true" />{{ t('order.jain') }}
      </Btn>
    </header>

    <div v-if="o.order.data.value && o.order.data.value.status !== 'open'" class="flex items-center justify-between gap-3 bg-info-soft px-4 py-2 text-info">
      <span>{{ o.order.data.value.status === 'billed' ? t('err.order_not_open') : o.order.data.value.status }}</span>
      <Btn v-if="o.order.data.value.status === 'billed'" variant="primary" class="!min-h-11" @click="router.push(`/order/${id}/pay`)">{{ t('bill.balance') }}</Btn>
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
      <aside v-if="o.order.data.value" class="hidden w-96 shrink-0 xl:w-[28rem] border-l border-line bg-surface p-4 md:block">
        <TicketPane :order="o.order.data.value" :total-paise="o.totals.value?.totalPaise ?? 0" :firing="o.fire.isPending.value"
          @qty="(l, n) => o.setQty.mutate({ line: l, qty: n })" @remove="(l) => o.remove.mutate(l)" @void="(l) => (voiding = l)"
          @send="o.fire.mutate()" @bill="billOpen = true" @cancel="cancelling = true" />
      </aside>
    </div>

    <button v-if="o.order.data.value" class="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex min-h-14 items-center justify-between rounded-ctl bg-accent px-4 text-accent-ink shadow-lg md:hidden" @click="ticketOpen = true">
      <span class="font-semibold">{{ t('order.items', { n: lines.reduce((a, l) => a + l.qty, 0) }) }}<span v-if="unsent" class="ml-2 rounded-full bg-accent-ink/20 px-2 text-sm">{{ unsent }} {{ t('order.notSent').toLowerCase() }}</span></span>
      <span class="flex items-center gap-2 text-lg font-bold"><Money :paise="o.totals.value?.totalPaise ?? 0" /><ChevronUp class="size-5" aria-hidden="true" /></span>
    </button>

    <Sheet :open="ticketOpen" :title="t('order.ticket')" @close="ticketOpen = false">
      <div class="h-[70dvh]">
        <TicketPane v-if="o.order.data.value" :order="o.order.data.value" :total-paise="o.totals.value?.totalPaise ?? 0" :firing="o.fire.isPending.value"
          @qty="(l, n) => o.setQty.mutate({ line: l, qty: n })" @remove="(l) => o.remove.mutate(l)" @void="(l) => (voiding = l)"
          @send="o.fire.mutate(undefined, { onSuccess: () => (ticketOpen = false) })" @bill="billOpen = true; ticketOpen = false" @cancel="cancelling = true; ticketOpen = false" />
      </div>
    </Sheet>

    <ModifierSheet :item="customising?.item ?? null" :groups="customising ? groupsOf(customising.item, groups) : []" :initial="customising?.initial ?? []"
      @close="customising = null" @add="(v) => { commit(customising!.item, v.modifiers, v.note); customising = null; }" />
    <ReasonSheet :open="!!voiding" :title="t('order.void')" @close="voiding = null" @pick="voidSent" />
    <ReasonSheet :open="cancelling" title="Cancel order" @close="cancelling = false" @pick="cancelOrder" />
    <BillSheet v-if="o.order.data.value && o.outlet.data.value" :open="billOpen" :order="o.order.data.value" :outlet="o.outlet.data.value" :unsent="unsent"
      :loading="o.bill.isPending.value" @close="billOpen = false" @confirm="generate" />
  </div>
</template>
