<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { ClipboardList } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Chip from '../../shared/ui/Chip.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import { useOutletQuery } from '../../shared/api/query.ts';
import { lang, t } from '../../shared/i18n/index.ts';

/** Every bill that is not finished yet: still being built or held, or issued and waiting for payment. Tapping one continues it where it belongs. */
interface Row { id: string; channel: string; status: 'open' | 'billed'; tableName: string | null; customerName: string | null; jobId: string | null; jobNo: number | null; openedAt: string; subtotalPaise: number }
const router = useRouter();
const orders = useOutletQuery<Row[]>(() => '/orders', { live: 8000 });
// Waiting-for-payment bills first, then the newest.
// A counter bill nobody has added anything to is not an order: the sell screen opens one in advance and the server clears it later.
const rows = computed(() => (orders.data.value ?? []).filter((r) => !(r.channel === 'counter' && r.status === 'open' && r.subtotalPaise === 0)).sort((a, b) => (a.status === b.status ? +new Date(b.openedAt) - +new Date(a.openedAt) : a.status === 'billed' ? -1 : 1)));

function title(r: Row) {
  if (r.channel === 'job') return t('oo.job', { n: r.jobNo ?? '' });
  if (r.channel === 'counter') return t('oo.counter');
  return r.tableName ?? t('order.takeaway');
}
function ago(iso: string) {
  const mins = Math.round((Date.now() - +new Date(iso)) / 60_000), f = new Intl.RelativeTimeFormat(lang.value, { numeric: 'auto' });
  return mins < 60 ? f.format(-Math.max(mins, 0), 'minute') : mins < 1440 ? f.format(-Math.round(mins / 60), 'hour') : f.format(-Math.round(mins / 1440), 'day');
}
function open(r: Row) {
  if (r.status === 'billed') return router.push(`/order/${r.id}/pay`);
  if (r.channel === 'job' && r.jobId) return router.push(`/jobs/${r.jobId}`);
  if (r.channel === 'counter') { try { localStorage.setItem('pos.sell', r.id); } catch { /* private mode */ } return router.push('/sell'); }
  return router.push(`/order/${r.id}`);
}
</script>

<template>
  <main class="page space-y-3">
    <h1 class="text-xl font-bold tracking-tight lg:hidden">{{ t('today.open') }}</h1>
    <AsyncState :icon="ClipboardList" :q="orders" :is-empty="() => rows.length === 0" :empty="t('oo.empty')">
      <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        <ListRow v-for="r in rows" :key="r.id" @open="open(r)">
          <span class="min-w-0 flex-1">
            <span class="flex flex-wrap items-center gap-2"><span class="break-words font-semibold">{{ title(r) }}</span><Chip :tone="r.status === 'billed' ? 'accent' : 'info'">{{ t(r.status === 'billed' ? 'oo.billed' : 'oo.open') }}</Chip></span>
            <span class="block truncate text-sm text-ink-2">{{ r.customerName ?? t('cust.walkIn') }} · {{ ago(r.openedAt) }}</span>
          </span>
          <Money :paise="r.subtotalPaise" class="text-lg font-bold" />
        </ListRow>
      </ul>
    </AsyncState>
  </main>
</template>
