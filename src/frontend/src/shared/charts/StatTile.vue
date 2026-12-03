<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-vue-next';
import Sparkline from './Sparkline.vue';
import { delta } from './format.ts';

/** label · value · signed delta vs a named period · optional trend. Direction x "is up good?" decides the colour; the arrow and sign always carry it too. */
const props = withDefaults(defineProps<{ label: string; value: string; cur: number; prev: number; against: string; upIsGood?: boolean; trend?: number[]; /** Makes the tile a link to the records behind the number. */ to?: RouteLocationRaw }>(), { upIsGood: true });
const d = computed(() => delta(props.cur, props.prev));
const good = computed(() => d.value.dir === 'flat' || (d.value.dir === 'up') === props.upIsGood);
const text = computed(() => (d.value.pct === null ? (d.value.dir === 'up' ? 'new' : '—') : `${d.value.pct > 0 ? '+' : ''}${d.value.pct.toFixed(Math.abs(d.value.pct) < 10 ? 1 : 0)}%`));
</script>

<template>
  <component :is="to ? RouterLink : 'div'" :to="to" class="card flex flex-col justify-between gap-3 p-4" :class="to && 'transition-colors hover:border-accent-strong hover:bg-sunk'">
    <div class="flex items-start justify-between gap-2"><p class="eyebrow">{{ label }}</p><Sparkline v-if="trend && trend.length > 1" :values="trend" /></div>
    <p class="kpi num whitespace-nowrap text-2xl xl:text-3xl">{{ value }}</p>
    <p class="flex items-center gap-1.5 text-sm" :class="d.dir === 'flat' ? 'text-ink-2' : good ? 'text-ok' : 'text-danger'">
      <component :is="d.dir === 'up' ? ArrowUpRight : d.dir === 'down' ? ArrowDownRight : Minus" class="size-4" aria-hidden="true" /><span class="num font-semibold">{{ text }}</span><span class="sr-only">{{ against }}</span>
    </p>
  </component>
</template>
