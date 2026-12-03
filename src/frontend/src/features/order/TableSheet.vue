<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Sheet from '../../shared/ui/Sheet.vue';
import Btn from '../../shared/ui/Btn.vue';
import GuestPicker from '../../shared/ui/GuestPicker.vue';
import Money from '../../shared/ui/Money.vue';
import { useOutletQuery } from '../../shared/api/query.ts';
import type { Order, TableRow } from '../../shared/api/types.ts';
import { t } from '../../shared/i18n/index.ts';

/** Everything you can change about the table an order sits on: guest count, move it, or merge other tables into it. */
const props = defineProps<{ open: boolean; order: Order; busy?: boolean }>();
const emit = defineEmits<{ close: []; pax: [n: number]; shift: [table: TableRow]; merge: [tables: TableRow[]] }>();

const tables = useOutletQuery<TableRow[]>(() => '/tables', { live: 5000 });
const byName = (a: TableRow, b: TableRow) => a.name.localeCompare(b.name, undefined, { numeric: true });
const free = computed(() => (tables.data.value ?? []).filter((x) => x.status === 'vacant' && !x.activeOrderId && x.id !== props.order.tableId).sort(byName));
// Only open orders can be merged (a billed table already has its invoice).
const others = computed(() => (tables.data.value ?? []).filter((x) => x.status === 'occupied' && x.activeOrderId && x.activeOrderId !== props.order.id).sort(byName));
const pax = ref(2);
const picked = ref<string[]>([]);
watch(() => props.open, (o) => { if (o) { pax.value = props.order.pax ?? 2; picked.value = []; } });
const toggle = (id: string) => { picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id]; };
</script>

<template>
  <Sheet :open="open" :title="`${order.table?.name ?? ''} · ${t('tbl.options')}`" @close="emit('close')">
    <div class="space-y-5">
      <section>
        <h3 class="label">{{ t('tbl.guests') }}</h3>
        <GuestPicker v-model="pax" />
        <Btn class="mt-2 w-full" :disabled="pax === order.pax" :loading="busy" @click="emit('pax', pax)">{{ t('tbl.guestsSave') }}</Btn>
      </section>

      <section>
        <h3 class="label">{{ t('tbl.shift') }}</h3>
        <p class="mb-2 text-sm text-ink-2">{{ t('tbl.shiftHint') }}</p>
        <p v-if="!free.length" class="rounded-ctl bg-sunk p-3 text-ink-2">{{ t('tbl.noFree') }}</p>
        <div v-else class="grid grid-cols-3 gap-2"><Btn v-for="x in free" :key="x.id" @click="emit('shift', x)">{{ x.name }}</Btn></div>
      </section>

      <section>
        <h3 class="label">{{ t('tbl.merge') }}</h3>
        <p class="mb-2 text-sm text-ink-2">{{ t('tbl.mergeHint') }}</p>
        <p v-if="!others.length" class="rounded-ctl bg-sunk p-3 text-ink-2">{{ t('tbl.noOthers') }}</p>
        <template v-else>
          <div class="grid grid-cols-2 gap-2">
            <Btn v-for="x in others" :key="x.id" :variant="picked.includes(x.id) ? 'selected' : 'secondary'" :aria-pressed="picked.includes(x.id)" class="justify-between" @click="toggle(x.id)">
              <span>{{ x.name }}</span><Money :paise="x.runningTotalPaise ?? 0" class="text-sm font-normal" />
            </Btn>
          </div>
          <Btn variant="primary" class="mt-2 w-full" :disabled="!picked.length" @click="emit('merge', others.filter((x) => picked.includes(x.id)))">{{ t('tbl.mergeDo', { n: picked.length }) }}</Btn>
        </template>
      </section>
    </div>
  </Sheet>
</template>
