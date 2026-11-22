<script setup lang="ts">
import { computed } from 'vue';
import { hideTip, showTip } from './tip.ts';

/** One whole split into parts: a thin segmented bar plus a list that carries the figures (swatch, name, amount, share). */
const props = defineProps<{ parts: { key: string; label: string; value: number; color: string }[]; format: (v: number) => string }>();
const total = computed(() => props.parts.reduce((a, p) => a + p.value, 0));
const share = (v: number) => (total.value ? Math.round((v / total.value) * 100) : 0);
function tipAt(e: Event, i: number) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const p = props.parts[i]!;
  showTip(r.left + r.width / 2, r.top + r.height / 2, p.label, [{ label: `${share(p.value)}%`, value: props.format(p.value), color: p.color }]);
}
</script>

<template>
  <div>
    <div class="flex h-2 gap-0.5" role="img" :aria-label="parts.map((p) => `${p.label} ${share(p.value)}%`).join(', ')">
      <span v-for="(p, i) in parts" :key="p.key" class="c-grow-x block h-full first:rounded-l-full last:rounded-r-full transition-[filter] hover:brightness-110" :style="{ flex: p.value, background: p.color, animationDelay: `${i * 70}ms` }"
        @pointerenter="tipAt($event, i)" @pointermove="tipAt($event, i)" @pointerleave="hideTip" />
    </div>
    <ul class="mt-3 divide-y divide-line">
      <li v-for="p in parts" :key="p.key" class="flex items-center gap-3 py-2 text-sm">
        <span class="size-2.5 shrink-0 rounded-[3px]" :style="{ background: p.color }" aria-hidden="true" />
        <span class="flex-1">{{ p.label }}</span><span class="num font-semibold">{{ format(p.value) }}</span><span class="num w-10 text-right text-ink-2">{{ share(p.value) }}%</span>
      </li>
    </ul>
  </div>
</template>
