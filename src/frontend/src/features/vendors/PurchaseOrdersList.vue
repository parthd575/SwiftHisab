<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ClipboardList, Plus } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import OrderSheet from './OrderSheet.vue';
import { PO_STATUS, usePurchaseOrders, useSavePo } from './purchasing.ts';
import { useVendors } from './vendors.ts';
import { dateOnly } from '../history/format.ts';
import { role } from '../../shared/lib/session.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t } from '../../shared/i18n/index.ts';

/** Every order placed with any vendor, filtered by where it stands. */
const router = useRouter();
const status = ref('ordered,partial');
const q = usePurchaseOrders(() => ({ status: status.value || undefined }));
const vendors = useVendors(), save = useSavePo();
const canEdit = computed(() => !!role() && roleAtLeast(role()!, 'manager'));
const ordering = ref(false);
const STATUSES = computed(() => [{ value: 'ordered,partial', label: t('po.f.open') }, { value: 'draft', label: t('po.s.draft') }, { value: 'received', label: t('po.s.received') }, { value: 'cancelled', label: t('po.s.cancelled') }, { value: '', label: t('hist.s.all') }]);
const onOrder = (body: { vendorId?: string; expectedOn: string | null; note: string | null; lines: { itemId: string; qty: number; unitCostPaise: number }[]; place: boolean }) =>
  save.mutate({ body }, { onSuccess: (r) => { toast(t(body.place ? 'po.placed' : 'mg.saved')); ordering.value = false; void router.push(`/purchase/${(r as { id: string }).id}`); } });
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-3">
      <div class="min-w-0 flex-1 overflow-x-auto"><Segmented v-model="status" :options="STATUSES" :label="t('po.orders')" /></div>
      <Btn v-if="canEdit" variant="primary" @click="ordering = true"><Plus class="size-5" aria-hidden="true" />{{ t('po.new') }}</Btn>
    </div>
    <AsyncState :icon="ClipboardList" :q="q" :is-empty="(d) => d.length === 0" :empty="t('po.none')" :hint="canEdit ? t('po.noneHint') : undefined">
      <template #default="{ data }">
        <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
          <ListRow v-for="o in data" :key="o.id" @open="router.push(`/purchase/${o.id}`)">
            <span class="min-w-0 flex-1">
              <span class="flex flex-wrap items-center gap-2"><span class="num font-semibold">{{ t('po.title', { n: o.poNo }) }}</span><Chip :tone="PO_STATUS[o.status].tone">{{ t(PO_STATUS[o.status].label) }}</Chip><Chip v-if="o.overdue" tone="danger">{{ t('po.overdue') }}</Chip></span>
              <span class="block truncate text-sm text-ink-2">{{ o.vendorName }} · {{ o.lines }} {{ t('po.itemsN') }}<template v-if="o.expectedOn"> · {{ t('po.expected') }} {{ dateOnly(o.expectedOn) }}</template></span>
              <span v-if="o.status === 'ordered' || o.status === 'partial'" class="mt-1 block h-1 overflow-hidden rounded-full bg-sunk" aria-hidden="true"><span class="block h-full rounded-full bg-ok" :style="{ width: `${Math.round(o.receivedRatio * 100)}%` }" /></span>
            </span>
            <Money :paise="o.orderedPaise" class="text-lg font-bold" />
          </ListRow>
        </ul>
      </template>
    </AsyncState>
    <OrderSheet :open="ordering" :vendors="vendors.data.value ?? []" :busy="save.isPending.value" @close="ordering = false" @save="onOrder" />
  </div>
</template>
