<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { compactMoney, niceScale } from './format.ts';
import { hideTip, showTip } from './tip.ts';

/** Area line for one series with an optional dashed comparison. Crosshair snaps to the nearest x; arrow keys do the same. */
const props = defineProps<{ values: number[]; labels: string[]; name: string; previous?: number[]; previousName?: string; previousLabels?: string[]; format: (v: number) => string; height?: number; partialLast?: boolean }>();
const root = ref<HTMLDivElement>();
const svg = ref<SVGSVGElement>();
const w = ref(640);
const active = ref<number | null>(null);
const H = computed(() => props.height ?? 240);
const m = { l: 48, r: 14, t: 14, b: 26 };
let ro: ResizeObserver | undefined;
onMounted(() => { ro = new ResizeObserver(([e]) => { w.value = Math.max(280, e!.contentRect.width); }); ro.observe(root.value!); });
onBeforeUnmount(() => ro?.disconnect());

const n = computed(() => props.values.length);
const scale = computed(() => niceScale(Math.max(1, ...props.values, ...(props.previous ?? []))));
const x = (i: number) => m.l + (n.value <= 1 ? (w.value - m.l - m.r) / 2 : (i * (w.value - m.l - m.r)) / (n.value - 1));
const y = (v: number) => H.value - m.b - (v / scale.value.max) * (H.value - m.t - m.b);
const path = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
const solidTo = computed(() => (props.partialLast && n.value > 2 ? n.value - 1 : n.value));
const partialPath = computed(() => `M${x(n.value - 2).toFixed(1)},${y(props.values[n.value - 2]!).toFixed(1)}L${x(n.value - 1).toFixed(1)},${y(props.values[n.value - 1]!).toFixed(1)}`);
const area = computed(() => `${path(props.values)}L${x(n.value - 1)},${H.value - m.b}L${x(0)},${H.value - m.b}Z`);
const xTicks = computed(() => { const k = Math.min(n.value, w.value < 480 ? 4 : 7); return Array.from(new Set(Array.from({ length: k }, (_, i) => Math.round((i * (n.value - 1)) / Math.max(1, k - 1))))); });

function at(i: number) {
  active.value = i;
  const r = svg.value!.getBoundingClientRect();
  // A comparison point is a different day from the one in the tip's title, so it is labelled with its own date.
  const rows = [{ label: props.previousLabels ? '' : props.name, value: props.format(props.values[i]!), color: getComputedStyle(svg.value!).getPropertyValue('--s1') }]; // the tip sits outside a night panel, so it takes the line's actual colour
  if (props.previous) rows.push({ label: props.previousLabels?.[i] ?? props.previousName ?? '', value: props.format(props.previous[i] ?? 0), color: 'var(--ink-2)', dashed: true } as never);
  showTip(r.left + x(i), r.top + y(props.values[i]!), `${props.labels[i] ?? ''}${props.partialLast && i === n.value - 1 ? ' · so far' : ''}`, rows);
}
function move(e: PointerEvent) {
  const r = svg.value!.getBoundingClientRect();
  at(Math.min(n.value - 1, Math.max(0, Math.round(n.value <= 1 ? 0 : ((e.clientX - r.left - m.l) / (w.value - m.l - m.r)) * (n.value - 1)))));
}
function key(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault(); at(Math.min(n.value - 1, Math.max(0, (active.value ?? n.value - 1) + (e.key === 'ArrowRight' ? 1 : -1))));
}
const leave = () => { active.value = null; hideTip(); };
</script>

<template>
  <div ref="root" class="w-full min-w-0 overflow-hidden">
    <svg ref="svg" :width="w" :height="H" class="block max-w-full touch-pan-y select-none" role="img" tabindex="0" :aria-label="`${name}: ${labels[0]} to ${labels[n - 1]}. Use left and right arrow keys to read values.`"
      @pointermove="move" @pointerleave="leave" @focus="at(n - 1)" @blur="leave" @keydown="key">
      <g v-for="t in scale.ticks" :key="t"><line :x1="m.l" :x2="w - m.r" :y1="y(t)" :y2="y(t)" stroke="var(--line)" stroke-width="1" /><text :x="m.l - 8" :y="y(t) + 4" text-anchor="end" font-size="11" fill="var(--ink-2)">{{ compactMoney(t) }}</text></g>
      <text v-for="i in xTicks" :key="i" :x="x(i)" :y="H - 6" :text-anchor="i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'" font-size="11" fill="var(--ink-2)">{{ labels[i] }}</text>
      <path v-if="n > 1" :key="`a${n}`" :d="area" fill="var(--s1)" fill-opacity=".1" class="c-fade" />
      <path v-if="previous && n > 1" :key="`p${n}`" :d="path(previous)" class="c-fade" fill="none" stroke="var(--ink-2)" stroke-opacity=".7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 5" />
      <path v-if="n > 1" :key="`l${n}`" :d="path(values.slice(0, solidTo))" pathLength="1" class="c-draw" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <path v-if="partialLast && n > 2" :key="`t${n}`" :d="partialPath" class="c-fade" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linecap="round" stroke-dasharray="6 5" />
      <line v-if="active !== null" :x1="x(active)" :x2="x(active)" :y1="m.t" :y2="H - m.b" stroke="var(--ink-2)" stroke-opacity=".5" />
      <circle :key="`c${n}`" :cx="x(active ?? n - 1)" :cy="y(values[active ?? n - 1] ?? 0)" r="5" :class="active === null ? 'c-fade' : ''" :fill="partialLast && (active ?? n - 1) === n - 1 ? 'var(--surface)' : 'var(--s1)'" stroke="var(--s1)" :stroke-width="partialLast && (active ?? n - 1) === n - 1 ? 2.5 : 0" />
      <circle v-if="!(partialLast && (active ?? n - 1) === n - 1)" :cx="x(active ?? n - 1)" :cy="y(values[active ?? n - 1] ?? 0)" r="7" fill="none" stroke="var(--surface)" stroke-width="2" />
    </svg>
    <div class="mt-1 flex items-center gap-4 text-sm text-ink-2">
      <span class="flex items-center gap-1.5"><svg width="16" height="6" aria-hidden="true"><line x1="0" y1="3" x2="16" y2="3" stroke="var(--s1)" stroke-width="2.5" stroke-linecap="round" /></svg>{{ name }}</span>
      <span v-if="partialLast && n > 2" class="flex items-center gap-1.5"><svg width="16" height="6" aria-hidden="true"><line x1="0" y1="3" x2="16" y2="3" stroke="var(--s1)" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="4 3" /></svg>Today so far</span>
      <span v-if="previous" class="flex items-center gap-1.5"><svg width="16" height="6" aria-hidden="true"><line x1="0" y1="3" x2="16" y2="3" stroke="var(--ink-2)" stroke-opacity=".7" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="2 5" /></svg>{{ previousName }}</span>
    </div>
  </div>
</template>
