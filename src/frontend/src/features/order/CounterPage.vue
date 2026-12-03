<script setup lang="ts">
import { computed } from 'vue';
import { ReceiptText as EmptyReceiptText } from 'lucide-vue-next';
import { useRouter } from 'vue-router';
import { Plus } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import { TABLE_STATUS } from '../floor/status.ts';
import Money from '../../shared/ui/Money.vue';
import { useNewTakeaway } from './actions.ts';
import { useOutletQuery } from '../../shared/api/query.ts';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import { vRoving } from '../../shared/lib/roving.ts';
import { t } from '../../shared/i18n/index.ts';
import { useNow, minutesSince, formatAge } from '../../shared/lib/clock.ts';

interface Row { id: string; channel: string; status: 'open' | 'billed'; subtotalPaise: number; openedAt: string; tableId: string | null; tableName: string | null }
const router = useRouter();
const now = useNow();
const orders = useOutletQuery<Row[]>(() => '/orders', { live: 8000 }); // open + billed, table orders and takeaways together
const groups = computed(() => [
  { label: 'oo.billed' as const, rows: (orders.data.value ?? []).filter((r) => r.status === 'billed') },
  { label: 'oo.open' as const, rows: (orders.data.value ?? []).filter((r) => r.status === 'open') },
].filter((g) => g.rows.length));
const create = useNewTakeaway();
// A billed order is waiting for payment, so it opens the payment screen rather than the menu.
const go = (r: Row) => router.push(r.status === 'billed' ? `/order/${r.id}/pay` : `/order/${r.id}`);
useShortcuts([{ keys: 'n', label: 'sc.newTakeaway', group: 'sc.g.order', run: () => create.mutate() }]);
</script>

<template>
  <main class="page space-y-5">
    <Btn variant="primary" lg class="w-full sm:w-auto" :loading="create.isPending.value" @click="create.mutate()"><Plus class="size-6" aria-hidden="true" />{{ t('order.counterNew') }}<Kbd keys="n" /></Btn>
    <AsyncState :icon="EmptyReceiptText" :q="orders" :is-empty="(d) => d.length === 0" :empty="t('order.empty')">
      <!-- Bills waiting for money come first: that customer is standing at the counter. -->
      <section v-for="g in groups" :key="g.label">
        <h2 class="mb-2 text-lg font-bold">{{ t(g.label) }} <span class="num font-normal text-ink-2">{{ g.rows.length }}</span></h2>
        <ul v-roving="'[data-nav]'" class="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
          <li v-for="r in g.rows" :key="r.id">
            <button type="button" data-nav class="flex min-h-26 w-full flex-col justify-between rounded-card border-2 shadow-[var(--lift)] p-3 text-left transition active:scale-[.97]" :class="r.status === 'billed' ? [TABLE_STATUS.bill_printed.edge, TABLE_STATUS.bill_printed.tint] : 'border-transparent bg-surface'" @click="go(r)">
              <span class="flex w-full items-baseline justify-between gap-2"><span class="min-w-0 truncate text-lg font-bold" :title="r.tableName ?? undefined">{{ r.tableName ?? t('order.takeaway') }}</span><span class="num shrink-0 text-sm text-ink-2">{{ formatAge(minutesSince(r.openedAt, now)) }}</span></span>
              <Money :paise="r.subtotalPaise" class="text-2xl font-bold" :class="{ 'text-ink-2': !r.subtotalPaise }" />
            </button>
          </li>
        </ul>
      </section>
    </AsyncState>
  </main>
</template>
