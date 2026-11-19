<script setup lang="ts">
import { useRouter } from 'vue-router';
import { Plus } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Money from '../../shared/ui/Money.vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletPath, useOutletQuery } from '../../shared/api/query.ts';
import { t } from '../../shared/i18n/index.ts';
import { useNow, minutesSince } from '../../shared/lib/clock.ts';

interface Row { id: string; channel: string; status: string; subtotalPaise: number; openedAt: string; tableId: string | null }
const router = useRouter();
const now = useNow();
const orders = useOutletQuery<Row[]>(() => '/orders?status=open', { live: 8000 });
// Counter mode is the same Order screen with no table: one code path, two workflows.
const create = useAction((_: void, key) => api<{ id: string }>('POST', outletPath('/orders'), { body: { channel: 'takeaway' }, key }),
  { onSuccess: (o) => router.push(`/order/${o.id}`) });
</script>

<template>
  <main class="page space-y-4">
    <Btn variant="primary" lg class="w-full" :loading="create.isPending.value" @click="create.mutate()"><Plus class="size-6" aria-hidden="true" />{{ t('order.counterNew') }}</Btn>
    <AsyncState :q="orders" :is-empty="(d) => !d.some((r) => !r.tableId)" :empty="t('order.empty')">
      <template #default="{ data }">
        <ul class="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          <li v-for="r in data.filter((x) => !x.tableId)" :key="r.id">
            <button class="card flex w-full items-center justify-between p-4 text-left" @click="router.push(`/order/${r.id}`)">
              <span class="num text-ink-2">{{ t('kds.min', { n: minutesSince(r.openedAt, now) }) }}</span><Money :paise="r.subtotalPaise" class="text-lg font-semibold" />
            </button>
          </li>
        </ul>
      </template>
    </AsyncState>
  </main>
</template>
