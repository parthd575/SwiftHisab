<script setup lang="ts">
import { computed } from 'vue';
import { hideTip, showTip } from './tip.ts';

/** Ranked horizontal bars, one hue, largest first, value at the tip. For comparing and ranking parts exactly. */
const props = defineProps<{ rows: { label: string; value: number; detail?: string }[]; format: (v: number) => string; name: string }>();
const max = computed(() => Math.max(1, ...props.rows.map((r) => r.value)));
function tipAt(e: Event, i: number) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const row = props.rows[i]!;
  showTip(r.left + r.width / 2, r.top + r.height / 2, row.label, [{ label: row.detail ?? props.name, value: props.format(row.value), color: 'var(--s1)' }]);
}
</script>

<template>
  <ol class="space-y-1">
    <li v-for="(r, i) in rows" :key="r.label" class="group grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 rounded-ctl py-1.5 hover:bg-sunk/60 focus-visible:bg-sunk/60" tabindex="0" :aria-label="`${r.label}: ${format(r.value)}`"
      @pointerenter="tipAt($event, i)" @pointermove="tipAt($event, i)" @pointerleave="hideTip" @focus="tipAt($event, i)" @blur="hideTip">
      <span class="truncate text-sm">{{ r.label }}</span>
      <span class="flex items-center gap-2">
        <span class="c-grow-x h-2.5 rounded-r-[4px] bg-[var(--s1)] transition-[filter] group-hover:brightness-110" :style="{ animationDelay: `${Math.min(i, 12) * 45}ms`, width: `calc((100% - 4.5rem) * ${r.value / max})`, minWidth: '4px' }" />
        <span class="num text-sm font-semibold">{{ format(r.value) }}</span>
      </span>
    </li>
  </ol>
</template>
