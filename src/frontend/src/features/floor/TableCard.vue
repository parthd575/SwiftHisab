<script setup lang="ts">
import { computed } from 'vue';
import { Clock, Users } from 'lucide-vue-next';
import Chip from '../../shared/ui/Chip.vue';
import TableIcon from './TableIcon.vue';
import Money from '../../shared/ui/Money.vue';
import { t } from '../../shared/i18n/index.ts';
import { formatAge, minutesSince } from '../../shared/lib/clock.ts';
import type { TableRow } from '../../shared/api/types.ts';
import { SLOW_MIN, TABLE_STATUS } from './status.ts';

const props = withDefaults(defineProps<{ table: TableRow; now: number; slowMin?: number; garden?: boolean }>(), { slowMin: SLOW_MIN });
const s = computed(() => TABLE_STATUS[props.table.status]);
const mins = computed(() => minutesSince(props.table.orderOpenedAt, props.now));
const busy = computed(() => props.table.status === 'occupied' || props.table.status === 'bill_printed');
</script>

<template>
  <button data-nav class="card card-hover relative flex min-h-28 flex-col justify-between gap-2 overflow-hidden border-l-4 p-3 text-left transition active:scale-[.98]" :class="[s.edge, s.tint]"
    :aria-label="`${table.name}, ${t(s.label)}`">
    <!-- Garden seating: a few trees along the bottom edge, faint enough that status and totals stay the focus. -->
    <svg v-if="garden" class="pointer-events-none absolute -bottom-1 text-ok" :class="busy ? 'left-1/2 h-11 w-24 -translate-x-1/2 opacity-20' : 'right-0 h-16 w-36 opacity-25'" viewBox="0 0 144 64" fill="currentColor" aria-hidden="true">
      <g><rect x="18" y="40" width="4" height="24" /><circle cx="20" cy="30" r="14" /><circle cx="10" cy="40" r="9" /><circle cx="31" cy="39" r="9" /></g>
      <g><rect x="70" y="30" width="5" height="34" /><path d="M72.5 2 56 34h33z" /><path d="M72.5 16 52 48h41z" /></g>
      <g><rect x="116" y="42" width="4" height="22" /><circle cx="118" cy="34" r="11" /><circle cx="109" cy="43" r="8" /><circle cx="128" cy="42" r="8" /></g>
    </svg>
    <!-- Status always sits top-right on the same line; the card is wide enough for normal names and a very long one is cut with an ellipsis (full name on hover). -->
    <div class="flex items-start justify-between gap-2">
      <span class="flex min-w-0 flex-1 items-center gap-1.5"><TableIcon class="size-6 shrink-0 text-ink-2" /><span class="min-w-0 truncate text-xl font-bold leading-none" :title="table.name">{{ table.name }}</span></span>
      <Chip :tone="s.tone" :icon="s.icon" class="shrink-0">{{ t(s.label) }}</Chip>
    </div>
    <div v-if="busy" class="flex items-end justify-between">
      <span class="num flex items-center gap-1 text-sm" :class="mins >= slowMin ? 'font-semibold text-danger' : 'text-ink-2'">
        <Clock class="size-4" :class="mins >= slowMin ? 'motion-safe:animate-pulse' : ''" aria-hidden="true" />{{ formatAge(mins) }}
      </span>
      <span class="font-semibold"><Money :paise="table.runningTotalPaise ?? 0" /></span>
    </div>
    <span v-else-if="table.status === 'cleaning'" class="h-11" />
    <span v-else class="flex items-center gap-1 text-sm text-ink-2"><Users class="size-4" aria-hidden="true" />{{ t('floor.seats', { n: table.seats }) }}</span>
  </button>
</template>
