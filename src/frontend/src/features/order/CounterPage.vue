<script setup lang="ts">
import { ReceiptText as EmptyReceiptText } from 'lucide-vue-next';
import { useRouter } from 'vue-router';
import { Plus } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import Chip from '../../shared/ui/Chip.vue';
import { TABLE_STATUS } from '../floor/status.ts';
import Money from '../../shared/ui/Money.vue';
import { useNewTakeaway } from './actions.ts';
import { useOutletQuery } from '../../shared/api/query.ts';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import { t } from '../../shared/i18n/index.ts';
import { useNow, minutesSince, formatAge } from '../../shared/lib/clock.ts';

interface Row { id: string; channel: string; status: 'open' | 'billed'; subtotalPaise: number; openedAt: string; tableId: string | null; tableName: string | null }
const router = useRouter();
const now = useNow();
const orders = useOutletQuery<Row[]>(() => '/orders', { live: 8000 }); // open + billed, table orders and takeaways together
const create = useNewTakeaway();
// A billed order is waiting for payment, so it opens the payment screen rather than the menu.
const go = (r: Row) => router.push(r.status === 'billed' ? `/order/${r.id}/pay` : `/order/${r.id}`);
useShortcuts([{ keys: 'n', label: 'sc.newTakeaway', group: 'sc.g.order', run: () => create.mutate() }]);
</script>

<template>
  <main class="page space-y-4">
    <Btn variant="primary" lg class="w-full" :loading="create.isPending.value" @click="create.mutate()"><Plus class="size-6" aria-hidden="true" />{{ t('order.counterNew') }}<Kbd keys="n" /></Btn>
    <AsyncState :icon="EmptyReceiptText" :q="orders" :is-empty="(d) => d.length === 0" :empty="t('order.empty')">
      <template #default="{ data }">
        <ul class="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          <li v-for="r in data" :key="r.id">
            <button class="card flex w-full items-center gap-3 p-4 text-left" @click="go(r)">
              <span class="min-w-0 flex-1">
                <span class="block truncate text-xl font-bold leading-tight" :title="r.tableName ?? undefined">{{ r.tableName ?? t('order.takeaway') }}</span>
                <span class="num text-sm text-ink-2">{{ formatAge(minutesSince(r.openedAt, now)) }}</span>
              </span>
              <Chip v-if="r.status === 'billed'" :tone="TABLE_STATUS.bill_printed.tone" :icon="TABLE_STATUS.bill_printed.icon" class="shrink-0">{{ t(TABLE_STATUS.bill_printed.label) }}</Chip>
              <Money :paise="r.subtotalPaise" class="shrink-0 text-lg font-semibold" />
            </button>
          </li>
        </ul>
      </template>
    </AsyncState>
  </main>
</template>
