<script setup lang="ts">
import { computed } from 'vue';
import { Clock, Users } from 'lucide-vue-next';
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
  <!-- Read from a distance: name first, then the money. Colour, icon and word all say the same status. -->
  <button data-nav class="relative flex min-h-26 flex-col justify-between overflow-hidden rounded-card border-2 shadow-[var(--lift)] p-2.5 text-left sm:p-3 transition active:scale-[.97]" :class="[s.edge, s.tint || 'bg-surface']"
    :aria-label="`${table.name}, ${t(s.label)}`">
    <!-- Garden seating: a few trees along the bottom edge, faint enough that the words stay the focus. -->
    <svg v-if="garden && table.status === 'vacant'" class="pointer-events-none absolute -bottom-px right-1 h-7 w-16 text-ok opacity-30" viewBox="0 0 144 64" fill="currentColor" aria-hidden="true">
      <g><rect x="18" y="40" width="4" height="24" /><circle cx="20" cy="30" r="14" /><circle cx="10" cy="40" r="9" /><circle cx="31" cy="39" r="9" /></g>
      <g><rect x="70" y="30" width="5" height="34" /><path d="M72.5 2 56 34h33z" /><path d="M72.5 16 52 48h41z" /></g>
      <g><rect x="116" y="42" width="4" height="22" /><circle cx="118" cy="34" r="11" /><circle cx="109" cy="43" r="8" /><circle cx="128" cy="42" r="8" /></g>
    </svg>
    <span class="flex w-full items-center justify-between gap-2"><span class="min-w-0 truncate font-display font-bold leading-tight" :class="table.name.length > 6 ? 'text-lg' : 'text-2xl'" :title="table.name">{{ table.name }}</span><component :is="table.status === 'vacant' ? TableIcon : s.icon" class="size-6 shrink-0" :class="s.text" aria-hidden="true" /></span>
    <Money v-if="busy" :paise="table.runningTotalPaise ?? 0" class="text-xl font-bold" />
    <span v-if="table.status === 'cleaning'" class="h-11" />
    <span v-else class="relative flex w-full flex-wrap items-center gap-x-1 text-sm" :class="busy ? 'justify-between' : '!gap-x-3'">
      <span class="font-semibold" :class="s.text">{{ t(s.label) }}</span>
      <span v-if="busy" class="num flex items-center gap-1" :class="mins >= slowMin ? 'font-bold text-danger' : 'text-ink-2'"><Clock v-if="mins >= slowMin" class="size-4" aria-hidden="true" />{{ formatAge(mins) }}</span>
      <span v-else class="num flex items-center gap-1 text-ink-2"><Users class="size-4" aria-hidden="true" /><span class="sr-only">{{ t('floor.seats', { n: table.seats }) }}</span><span aria-hidden="true">{{ table.seats }}</span></span>
    </span>
  </button>
</template>
