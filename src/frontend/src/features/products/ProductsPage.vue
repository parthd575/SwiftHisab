<script setup lang="ts">
import { Package as EmptyPackage } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { Pencil, Plus } from 'lucide-vue-next';
import { formatQty, uuidv7 } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import NameSheet from '../manage/NameSheet.vue';
import ProductSheet from './ProductSheet.vue';
import { api } from '../../shared/api/client.ts';
import { outletKey, outletPath } from '../../shared/api/query.ts';
import { useResource } from '../../shared/api/resource.ts';
import type { Category, ItemRow } from '../../shared/api/types.ts';
import { allNames, localName, t } from '../../shared/i18n/index.ts';
import { rank } from '../../shared/lib/keys.ts';
import { toast } from '../../shared/lib/toast.ts';
import { usePaletteSource, useShortcuts } from '../../shared/lib/shortcuts.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { stockState } from '../stock/stock.ts';
import { businessType } from '../../shared/lib/profile.ts';
import { net } from '../../shared/offline/state.ts';

const { outlet } = useOutletRecord();
const garage = businessType() === 'garage';
const items = useResource<ItemRow>('/items'), cats = useResource<Category>('/categories');
const q = ref(''), filter = ref<'all' | 'low'>('all'), editing = ref<{ item: ItemRow | null } | null>(null);
const cat = ref('all'), editingCat = ref<{ cat: Category | null } | null>(null);
const selectedCat = computed(() => cats.items.value.find((c) => c.id === cat.value) ?? null);
const rows = computed(() => rank(items.items.value.filter((i) => (filter.value === 'all' || stockState(i) !== 'ok') && (cat.value === 'all' || i.categoryId === cat.value)), q.value, (i) => `${allNames(i)} ${i.barcode ?? ''}`));
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => { editing.value = { item: null }; } }]);
usePaletteSource(() => items.items.value.map((i) => ({ id: `prod:${i.id}`, label: i.name, group: 'cp.menu' as const, hint: t('cp.edit'), keywords: `${allNames(i)} ${i.barcode ?? ''}`, run: () => { editing.value = { item: i }; } })));

function save(body: Record<string, unknown>, openingQty: number) {
  const item = editing.value?.item;
  items.save.mutate({ id: item?.id, body }, { onSuccess: async (row) => {
    // Opening stock is a ledger entry like any other, so the item's history starts with it.
    if (openingQty > 0) await api('POST', outletPath('/stock/movements'), { key: uuidv7(), body: { itemId: (row as ItemRow).id, kind: 'opening', qty: openingQty } }).catch(() => undefined);
    if (net.online) items.list.refetch();
    toast(t('mg.saved')); editing.value = null;
  } });
}
const saveCat = (v: { name: string; names: Record<string, string> }) => cats.save.mutate({ id: editingCat.value?.cat?.id, body: v }, { onSuccess: (row) => { toast(t('mg.saved')); if (!editingCat.value?.cat) cat.value = (row as Category).id; editingCat.value = null; } });
const removeCat = () => editingCat.value?.cat && cats.remove.mutate(editingCat.value.cat.id, { onSuccess: () => { toast(t('mg.removed')); editingCat.value = null; cat.value = 'all'; items.list.refetch(); } });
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
    <div class="-mx-4 flex gap-2 overflow-x-auto px-4" role="tablist" :aria-label="t('mg.category')">
      <Btn role="tab" :aria-selected="cat === 'all'" :variant="cat === 'all' ? 'selected' : 'secondary'" class="shrink-0 !min-h-11" @click="cat = 'all'">{{ t('cust.all') }}</Btn>
      <Btn v-for="c in cats.items.value" :key="c.id" role="tab" :aria-selected="cat === c.id" :variant="cat === c.id ? 'selected' : 'secondary'" class="shrink-0 !min-h-11" @click="cat = c.id">{{ localName(c) }}</Btn>
      <Btn class="shrink-0 !min-h-11" :aria-label="t('mg.newCategory')" @click="editingCat = { cat: null }"><Plus class="size-5" aria-hidden="true" />{{ t('mg.newCategory') }}</Btn>
      <Btn v-if="selectedCat" class="shrink-0 !min-h-11" :aria-label="t('mg.editCategory')" @click="editingCat = { cat: selectedCat }"><Pencil class="size-5" aria-hidden="true" /></Btn>
    </div>
    <AsyncState :icon="EmptyPackage" :q="items.list" :is-empty="() => rows.length === 0" :empty="t('prod.empty')">
      <template #empty><Btn v-if="!q" variant="primary" class="mt-3" @click="editing = { item: null }"><Plus class="size-5" aria-hidden="true" />{{ t(garage ? 'svc.new' : 'prod.new') }}</Btn></template>
      <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        <ListRow v-for="i in rows" :key="i.id" @open="editing = { item: i }">
          <span class="min-w-0 flex-1"><span class="block break-words font-medium">{{ i.name }}</span>
            <span class="num block text-sm text-ink-2"><Money :paise="i.basePricePaise" />/{{ i.unit }}<template v-if="i.barcode"> · {{ i.barcode }}</template></span></span>
          <Chip v-if="garage" tone="neutral">{{ t(i.kind === 'part' ? 'svc.part' : 'svc.service') }}</Chip>
          <Chip v-if="i.trackStock" :tone="stockState(i) === 'out' ? 'danger' : stockState(i) === 'low' ? 'accent' : 'neutral'"><span class="num">{{ formatQty(i.stockQty) }} {{ i.unit }}</span></Chip>
        </ListRow>
      </ul>
    </AsyncState>
    <ProductSheet :open="!!editing" :item="editing?.item ?? null" :categories="cats.items.value" :others="items.items.value" :default-gst="outlet?.defaultGstBps" :default-category="cat === 'all' ? '' : cat" :busy="items.save.isPending.value" @close="editing = null" @save="save" @remove="remove" />
    <NameSheet :open="!!editingCat" :title="editingCat?.cat ? t('mg.editCategory') : t('mg.newCategory')" :name="editingCat?.cat?.name ?? ''" :names="editingCat?.cat?.names" translatable
      :removable="!!editingCat?.cat" :busy="cats.save.isPending.value" @close="editingCat = null" @save="saveCat" @remove="removeCat" />
  </main>
</template>
