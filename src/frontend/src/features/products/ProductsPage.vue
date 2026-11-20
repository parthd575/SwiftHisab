<script setup lang="ts">
import { Package as EmptyPackage } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { Plus } from 'lucide-vue-next';
import { formatQty } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import ProductSheet from './ProductSheet.vue';
import { api } from '../../shared/api/client.ts';
import { outletKey, outletPath } from '../../shared/api/query.ts';
import { useResource } from '../../shared/api/resource.ts';
import type { Category, ItemRow } from '../../shared/api/types.ts';
import { allNames, t } from '../../shared/i18n/index.ts';
import { rank } from '../../shared/lib/keys.ts';
import { toast } from '../../shared/lib/toast.ts';
import { usePaletteSource, useShortcuts } from '../../shared/lib/shortcuts.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { stockState } from '../stock/stock.ts';
import { businessType } from '../../shared/lib/profile.ts';

const { outlet } = useOutletRecord();
const garage = businessType() === 'garage';
const items = useResource<ItemRow>('/items'), cats = useResource<Category>('/categories');
const q = ref(''), filter = ref<'all' | 'low'>('all'), editing = ref<{ item: ItemRow | null } | null>(null);
const rows = computed(() => rank(items.items.value.filter((i) => filter.value === 'all' || stockState(i) !== 'ok'), q.value, (i) => `${allNames(i)} ${i.barcode ?? ''}`));
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => { editing.value = { item: null }; } }]);
usePaletteSource(() => items.items.value.map((i) => ({ id: `prod:${i.id}`, label: i.name, group: 'cp.menu' as const, hint: t('cp.edit'), keywords: `${allNames(i)} ${i.barcode ?? ''}`, run: () => { editing.value = { item: i }; } })));

function save(body: Record<string, unknown>, openingQty: number) {
  const item = editing.value?.item;
  items.save.mutate({ id: item?.id, body }, { onSuccess: async (row) => {
    // Opening stock is a ledger entry like any other, so the item's history starts with it.
    if (openingQty > 0) await api('POST', outletPath('/stock/movements'), { body: { itemId: (row as ItemRow).id, kind: 'opening', qty: openingQty } }).catch(() => undefined);
    items.list.refetch(); toast(t('mg.saved')); editing.value = null;
  } });
}
const remove = () => { const i = editing.value?.item; if (i) items.remove.mutate(i.id, { onSuccess: () => { editing.value = null; toast(t('mg.removed')); } }); };
void outletKey;
</script>

<template>
  <main class="page space-y-4">
    <Btn variant="primary" class="w-full" @click="editing = { item: null }"><Plus class="size-5" aria-hidden="true" />{{ t(garage ? 'svc.new' : 'prod.new') }}<Kbd keys="n" /></Btn>
    <div class="flex flex-wrap gap-3">
      <input v-model="q" class="field min-w-0 flex-1 basis-56" type="search" :placeholder="t('prod.search')" :aria-label="t('prod.search')" autocomplete="off" />
      <div class="w-full sm:w-72"><Segmented v-model="filter" :options="[{ value: 'all', label: t('cust.all') }, { value: 'low', label: t('stock.low') }]" :label="t('nav.products')" /></div>
    </div>
    <AsyncState :icon="EmptyPackage" :q="items.list" :is-empty="() => rows.length === 0" :empty="t('prod.empty')">
      <template #empty><Btn v-if="!q" variant="primary" class="mt-3" @click="editing = { item: null }"><Plus class="size-5" aria-hidden="true" />{{ t(garage ? 'svc.new' : 'prod.new') }}</Btn></template>
      <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        <ListRow v-for="i in rows" :key="i.id" @open="editing = { item: i }">
          <span class="min-w-0 flex-1"><span class="block truncate font-medium">{{ i.name }}</span>
            <span class="num block text-sm text-ink-2"><Money :paise="i.basePricePaise" />/{{ i.unit }}<template v-if="i.barcode"> · {{ i.barcode }}</template></span></span>
          <Chip v-if="garage" tone="neutral">{{ t(i.kind === 'part' ? 'svc.part' : 'svc.service') }}</Chip>
          <Chip v-if="i.trackStock" :tone="stockState(i) === 'out' ? 'danger' : stockState(i) === 'low' ? 'accent' : 'neutral'"><span class="num">{{ formatQty(i.stockQty) }} {{ i.unit }}</span></Chip>
        </ListRow>
      </ul>
    </AsyncState>
    <ProductSheet :open="!!editing" :item="editing?.item ?? null" :categories="cats.items.value" :default-gst="outlet?.defaultGstBps" :busy="items.save.isPending.value" @close="editing = null" @save="save" @remove="remove" />
  </main>
</template>
