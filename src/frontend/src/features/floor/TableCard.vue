<script setup lang="ts">
import { computed } from 'vue';
import { Clock, Users } from 'lucide-vue-next';
import Chip from '../../shared/ui/Chip.vue';
import Money from '../../shared/ui/Money.vue';
import { t } from '../../shared/i18n/index.ts';
import { minutesSince } from '../../shared/lib/clock.ts';
import type { TableRow } from '../../shared/api/types.ts';
import { SLOW_MIN, TABLE_STATUS } from './status.ts';

const props = withDefaults(defineProps<{ table: TableRow; now: number; slowMin?: number }>(), { slowMin: SLOW_MIN });
const s = computed(() => TABLE_STATUS[props.table.status]);
const mins = computed(() => minutesSince(props.table.orderOpenedAt, props.now));
const busy = computed(() => props.table.status === 'occupied' || props.table.status === 'bill_printed');
</script>

<template>
  <button class="card card-hover flex min-h-28 flex-col justify-between gap-2 border-l-4 p-3 text-left transition active:scale-[.98]" :class="s.edge"
    :aria-label="`${table.name}, ${t(s.label)}`">
    <div class="flex items-start justify-between gap-2">
      <span class="text-xl font-bold leading-none">{{ table.name }}</span>
      <Chip :tone="s.tone" :icon="s.icon">{{ t(s.label) }}</Chip>
    </div>
    <div v-if="busy" class="flex items-end justify-between">
      <span class="num flex items-center gap-1 text-sm" :class="mins >= slowMin ? 'font-semibold text-danger' : 'text-ink-2'">
        <Clock class="size-4" aria-hidden="true" />{{ t('kds.min', { n: mins }) }}
      </span>
      <span class="font-semibold"><Money :paise="table.runningTotalPaise ?? 0" /></span>
    </div>
    <span v-else-if="table.status === 'cleaning'" class="h-11" />
    <span v-else class="flex items-center gap-1 text-sm text-ink-2"><Users class="size-4" aria-hidden="true" />{{ t('floor.seats', { n: table.seats }) }}</span>
  </button>
</template>
