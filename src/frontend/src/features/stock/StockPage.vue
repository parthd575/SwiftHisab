<script setup lang="ts">
import { Boxes as EmptyBoxes } from 'lucide-vue-next';
import { computed, reactive, ref, watch } from 'vue';
import { PackagePlus } from 'lucide-vue-next';
import { formatQty, parseRupees } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Field from '../../shared/ui/Field.vue';
import FormSheet from '../../shared/ui/FormSheet.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { useRoute } from 'vue-router';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import { useResource } from '../../shared/api/resource.ts';
import type { ItemRow, StockRow } from '../../shared/api/types.ts';
import { allNames, t } from '../../shared/i18n/index.ts';
import { rank } from '../../shared/lib/keys.ts';
import { toast } from '../../shared/lib/toast.ts';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import { stockState } from './stock.ts';
import { useVendors } from '../vendors/vendors.ts';

const stock = useOutletQuery<StockRow[]>(() => '/stock', { stale: 10_000 });
const products = useResource<ItemRow>('/items');
const route = useRoute();
const q = ref(''), filter = ref<'all' | 'low'>(route.query.filter === 'low' ? 'low' : 'all'), open = ref(false);   // the dashboard's Low tile opens this already filtered
const vendors = useVendors();
const f = reactive({ itemId: '', kind: 'purchase' as 'purchase' | 'adjust', qty: '', cost: '', note: '', search: '', vendorId: '' });
const err = ref<Record<string, string>>({});

const rows = computed(() => rank((stock.data.value ?? []).filter((s) => filter.value === 'all' || stockState(s) !== 'ok'), q.value, (s) => `${s.name} ${s.barcode ?? ''}`));
const choices = computed(() => rank(products.items.value, f.search, (i) => `${allNames(i)} ${i.barcode ?? ''}`).slice(0, 8));
const picked = computed(() => products.items.value.find((i) => i.id === f.itemId));
const start = (itemId = '', kind: 'purchase' | 'adjust' = 'purchase') => { Object.assign(f, { itemId, kind, qty: '', cost: '', note: '', search: '', vendorId: '' }); err.value = {}; open.value = true; };
watch(open, (o) => { if (!o) err.value = {}; });
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => start() }]);

const move = useAction((b: object, key) => api('POST', outletPath('/stock/movements'), { body: b, key }), { invalidate: () => [outletKey('stock'), outletKey('items'), outletKey('menu')] });
function submit() {
  const qty = Number(f.qty), e: Record<string, string> = {};
  if (!f.itemId) e.item = t('err.required');
  if (!qty || (f.kind === 'purchase' && qty < 0)) e.qty = t('err.validation_failed');
  const cost = f.cost ? parseRupees(f.cost) : undefined;
  if (f.cost && cost === null) e.cost = t('err.validation_failed');
  err.value = e;
  if (Object.keys(e).length) return;
  move.mutate({ itemId: f.itemId, kind: f.kind, qty, ...(cost ? { unitCostPaise: cost } : {}), ...(f.kind === 'purchase' && f.vendorId ? { vendorId: f.vendorId } : {}), ...(f.note ? { note: f.note } : {}) }, { onSuccess: () => { open.value = false; toast(t('stock.saved')); } });
}
</script>

<template>
  <main class="page space-y-4">
    <Btn variant="primary" class="w-full" @click="start()"><PackagePlus class="size-5" aria-hidden="true" />{{ t('stock.receive') }}<Kbd keys="n" /></Btn>
    <div class="flex flex-wrap gap-3">
      <input v-model="q" class="field min-w-0 flex-1 basis-56" type="search" :placeholder="t('prod.search')" :aria-label="t('prod.search')" autocomplete="off" />
      <div class="w-full sm:w-72"><Segmented v-model="filter" :options="[{ value: 'all', label: t('cust.all') }, { value: 'low', label: t('stock.low') }]" :label="t('nav.stock')" /></div>
    </div>
    <AsyncState :icon="EmptyBoxes" :q="stock" :is-empty="() => rows.length === 0" :empty="filter === 'low' ? t('stock.noneLow') : t('stock.empty')" :hint="t('stock.emptyHint')">
      <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        <ListRow v-for="s in rows" :key="s.id" @open="start(s.id, 'adjust')">
          <span class="min-w-0 flex-1"><span class="block break-words font-medium">{{ s.name }}</span>
            <span v-if="s.reorderLevel !== null" class="num block text-sm text-ink-2">{{ t('stock.reorderAt', { n: formatQty(s.reorderLevel), unit: s.unit }) }}</span></span>
          <Chip :tone="stockState(s) === 'out' ? 'danger' : stockState(s) === 'low' ? 'accent' : 'ok'"><span class="num">{{ formatQty(s.stockQty) }} {{ s.unit }}</span></Chip>
        </ListRow>
      </ul>
    </AsyncState>

    <FormSheet :open="open" :title="f.kind === 'purchase' ? t('stock.receive') : t('stock.correct')" :busy="move.isPending.value" @close="open = false" @submit="submit">
      <Segmented v-model="f.kind" :options="[{ value: 'purchase', label: t('stock.received') }, { value: 'adjust', label: t('stock.correction') }]" :label="t('nav.stock')" />
      <Field v-if="!picked" required :label="t('stock.product')" :error="err.item" v-slot="{ id }">
        <input :id="id" v-model="f.search" class="field" type="search" :placeholder="t('prod.search')" autocomplete="off" />
        <ul class="mt-1 divide-y divide-line rounded-ctl border border-line"><li v-for="i in choices" :key="i.id"><button type="button" class="min-h-11 w-full px-3 text-left hover:bg-sunk" @click="f.itemId = i.id">{{ i.name }}</button></li></ul>
      </Field>
      <p v-else class="flex items-center justify-between rounded-ctl bg-sunk p-3 font-medium">{{ picked.name }}<Btn variant="ghost" @click="f.itemId = ''">{{ t('common.change') }}</Btn></p>
      <div class="grid grid-cols-2 gap-3">
        <Field required :label="`${f.kind === 'purchase' ? t('stock.qtyIn') : t('stock.qtyChange')} (${picked?.unit ?? ''})`" :error="err.qty" :hint="f.kind === 'adjust' ? t('stock.adjustHint') : undefined" v-slot="{ id }"><input :id="id" v-model="f.qty" class="field num" inputmode="decimal" autocomplete="off" /></Field>
        <Field v-if="f.kind === 'purchase'" :label="`${t('prod.cost')} (₹)`" :error="err.cost" v-slot="{ id }"><input :id="id" v-model="f.cost" class="field num" inputmode="decimal" autocomplete="off" /></Field>
      </div>
      <Field v-if="f.kind === 'purchase' && vendors.data.value?.length" :label="t('stock.vendor')" v-slot="{ id }">
        <select :id="id" v-model="f.vendorId" class="field"><option value="">{{ t('stock.noVendor') }}</option><option v-for="v in vendors.data.value" :key="v.id" :value="v.id">{{ v.name }}</option></select>
      </Field>
      <Field :label="t('stock.note')" v-slot="{ id }"><input :id="id" v-model="f.note" class="field" maxlength="200" autocomplete="off" /></Field>
    </FormSheet>
  </main>
</template>
