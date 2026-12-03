<script setup lang="ts">
import { Store as EmptyStore } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { MessageCircle, Pencil, Phone, Plus, Wallet } from 'lucide-vue-next';
import { formatQty, roleAtLeast } from '@pos/shared';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import Segmented from '../../shared/ui/Segmented.vue';
import Sheet from '../../shared/ui/Sheet.vue';
import PurchaseOrdersList from './PurchaseOrdersList.vue';
import VendorSheet from './VendorSheet.vue';
import { telLink, useRemoveVendor, useSaveVendor, useVendor, useVendors, waLink } from './vendors.ts';
import { rank } from '../../shared/lib/keys.ts';
import { role } from '../../shared/lib/session.ts';
import { toast } from '../../shared/lib/toast.ts';
import { t } from '../../shared/i18n/index.ts';
import { usePaletteSource, useShortcuts } from '../../shared/lib/shortcuts.ts';

/** Supplier directory for every business type: find a vendor, call or WhatsApp in one tap, see what was bought from them. */
const route = useRoute(), router = useRouter();
const tab = computed({ get: () => (route.query.tab === 'orders' ? 'orders' : 'vendors'), set: (v) => void router.replace({ query: v === 'orders' ? { tab: 'orders' } : {} }) });
const list = useVendors(), save = useSaveVendor(), remove = useRemoveVendor();
const canEdit = computed(() => !!role() && roleAtLeast(role()!, 'manager'));
const q = ref(''), cat = ref(''), openId = ref<string | null>(null), editing = ref<'new' | 'edit' | null>(null);
const detail = useVendor(() => openId.value);
const categories = computed(() => [...new Set((list.data.value ?? []).map((v) => v.category).filter((c): c is string => !!c))].sort());
const rows = computed(() => rank((list.data.value ?? []).filter((v) => !cat.value || v.category === cat.value), q.value, (v) => `${v.name} ${v.phone ?? ''} ${v.contactPerson ?? ''} ${v.category ?? ''}`));
const date = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => { editing.value = 'new'; }, when: () => canEdit.value }]);
usePaletteSource(() => (list.data.value ?? []).map((v) => ({ id: `vendor:${v.id}`, label: v.name, group: 'cp.go' as const, keywords: `${v.phone ?? ''} ${v.category ?? ''} ${v.contactPerson ?? ''}`, run: () => { openId.value = v.id; } })));

const onSave = (body: Record<string, unknown>) => save.mutate({ id: editing.value === 'edit' ? openId.value ?? undefined : undefined, body }, { onSuccess: (v) => { toast(t('mg.saved')); editing.value = null; openId.value = (v as { id: string }).id; } });
const onRemove = () => openId.value && remove.mutate(openId.value, { onSuccess: () => { toast(t('mg.removed')); editing.value = null; openId.value = null; } });
</script>

<template>
  <main class="page space-y-4">
    <Segmented v-model="tab" :options="[{ value: 'vendors', label: t('nav.vendors') }, { value: 'orders', label: t('po.orders') }]" :label="t('nav.vendors')" />
    <PurchaseOrdersList v-if="tab === 'orders'" />
    <template v-else>
    <Btn v-if="canEdit" variant="primary" class="w-full" @click="editing = 'new'"><Plus class="size-5" aria-hidden="true" />{{ t('vend.new') }}<Kbd keys="n" /></Btn>
    <input v-model="q" class="field" type="search" :placeholder="t('vend.search')" :aria-label="t('vend.search')" autocomplete="off" />
    <div v-if="categories.length" class="flex flex-wrap gap-2" role="group" :aria-label="t('vend.category')">
      <Btn :variant="cat === '' ? 'selected' : 'secondary'" :aria-pressed="cat === ''" @click="cat = ''">{{ t('cust.all') }}</Btn>
      <Btn v-for="c in categories" :key="c" :variant="cat === c ? 'selected' : 'secondary'" :aria-pressed="cat === c" @click="cat = c">{{ c }}</Btn>
    </div>
    <AsyncState :icon="EmptyStore" :q="list" :is-empty="() => rows.length === 0" :empty="t('vend.empty')" :hint="canEdit ? t('vend.emptyHint') : undefined">
      <template #empty><Btn v-if="canEdit && !q && !cat" variant="primary" class="mt-3" @click="editing = 'new'"><Plus class="size-5" aria-hidden="true" />{{ t('vend.new') }}</Btn></template>
      <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        <ListRow v-for="v in rows" :key="v.id" @open="openId = v.id">
          <span class="min-w-0 flex-1"><span class="block break-words font-medium">{{ v.name }}</span>
            <span class="block truncate text-sm text-ink-2">{{ [v.category, v.contactPerson].filter(Boolean).join(' · ') }}</span></span>
          <Chip v-if="v.payablePaise > 0" tone="danger">{{ t('po.youOwe') }} <Money :paise="v.payablePaise" /></Chip>
          <template #end>
            <template v-if="v.phone">
              <a :href="telLink(v.phone)" class="btn btn-secondary !min-h-11 !px-3" :aria-label="`${t('vend.call')}: ${v.name}`"><Phone class="size-5" aria-hidden="true" /></a>
              <a :href="waLink(v.phone)" target="_blank" rel="noopener" class="btn btn-secondary !min-h-11 !px-3" :aria-label="`WhatsApp: ${v.name}`"><MessageCircle class="size-5" aria-hidden="true" /></a>
            </template>
          </template>
        </ListRow>
      </ul>
    </AsyncState>
    </template>

    <Sheet :open="!!openId && !editing" :title="detail.data.value?.name ?? t('nav.vendors')" @close="openId = null">
      <AsyncState :q="detail">
        <template #default="{ data: v }">
          <div class="space-y-4">
            <div class="space-y-1 rounded-card bg-sunk p-4">
              <Chip v-if="v.category" tone="neutral">{{ v.category }}</Chip>
              <p v-if="v.contactPerson" class="font-medium">{{ v.contactPerson }}</p>
              <p v-if="v.phone" class="num text-lg">{{ v.phone }}</p>
              <p v-if="v.gstin" class="num text-sm text-ink-2">GSTIN {{ v.gstin }}</p>
              <p v-if="v.address" class="text-sm text-ink-2">{{ v.address }}</p>
              <p v-if="v.notes" class="text-sm">{{ v.notes }}</p>
            </div>
            <div v-if="v.phone" class="grid grid-cols-2 gap-2">
              <a :href="telLink(v.phone)" class="btn btn-primary"><Phone class="size-5" aria-hidden="true" />{{ t('vend.call') }}</a>
              <a :href="waLink(v.phone)" target="_blank" rel="noopener" class="btn btn-secondary"><MessageCircle class="size-5" aria-hidden="true" />WhatsApp</a>
            </div>
            <Btn class="w-full" @click="router.push(`/vendors/${v.id}`)"><Wallet class="size-5" aria-hidden="true" />{{ t('po.account') }}</Btn>
            <Btn v-if="canEdit" class="w-full" @click="editing = 'edit'"><Pencil class="size-5" aria-hidden="true" />{{ t('vend.edit') }}</Btn>
            <h3 class="flex items-baseline justify-between font-semibold">{{ t('vend.bought') }}<span v-if="v.spentPaise" class="text-sm font-normal text-ink-2">{{ t('vend.spent') }} <Money :paise="v.spentPaise" /></span></h3>
            <ul class="max-h-[35dvh] divide-y divide-line overflow-y-auto">
              <li v-for="p in v.purchases" :key="p.id" class="flex items-center justify-between gap-3 py-2">
                <span><span class="block">{{ p.itemName }}</span><span class="num block text-sm text-ink-2">{{ date(p.createdAt) }}</span></span>
                <span class="num text-right"><span class="block">{{ formatQty(p.qty) }} {{ p.unit }}</span><span v-if="p.unitCostPaise" class="block text-sm text-ink-2"><Money :paise="p.unitCostPaise" />/{{ p.unit }}</span></span>
              </li>
              <li v-if="!v.purchases.length" class="py-4 text-center text-ink-2">{{ t('vend.noneBought') }}</li>
            </ul>
          </div>
        </template>
      </AsyncState>
    </Sheet>
    <VendorSheet :open="!!editing" :vendor="editing === 'edit' ? detail.data.value ?? null : null" :busy="save.isPending.value" @close="editing = null" @save="onSave" @remove="onRemove" />
  </main>
</template>
