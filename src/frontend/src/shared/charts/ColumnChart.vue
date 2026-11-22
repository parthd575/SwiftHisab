<script setup lang="ts">
import { computed } from 'vue';
import { compactMoney } from './format.ts';
import { hideTip, showTip } from './tip.ts';

/** Columns for one series with emphasis: the peak is the accent, the rest a quiet tint of the same hue. */
const props = defineProps<{ values: number[]; labels: string[]; name: string; format: (v: number) => string; height?: number }>();
const max = computed(() => Math.max(1, ...props.values));
const peak = computed(() => props.values.indexOf(Math.max(...props.values)));
const every = computed(() => (props.values.length > 16 ? 3 : props.values.length > 8 ? 2 : 1));
function tipAt(e: Event, i: number) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  showTip(r.left + r.width / 2, r.top + r.height / 2, props.labels[i] ?? '', [{ label: props.name, value: props.format(props.values[i]!), color: 'var(--s1)' }]);
}
</script>

<template>
  <div role="group" :aria-label="name">
    <div class="flex items-end gap-1 border-b border-line" :style="{ height: `${height ?? 180}px` }">
      <div v-for="(v, i) in values" :key="i" class="group flex h-full flex-1 flex-col items-center justify-end" tabindex="0" :aria-label="`${labels[i]}: ${format(v)}`"
        @pointerenter="tipAt($event, i)" @pointermove="tipAt($event, i)" @pointerleave="hideTip" @focus="tipAt($event, i)" @blur="hideTip">
        <span v-if="i === peak && v > 0" class="num mb-1 text-xs font-semibold">{{ compactMoney(v) }}</span>
        <span class="c-grow-y block w-full max-w-6 rounded-t-[4px] transition-[filter] group-hover:brightness-110 group-focus-visible:brightness-110"
          :style="{ animationDelay: `${Math.min(i, 20) * 30}ms`, height: `${Math.max(v > 0 ? 3 : 0, (v / max) * 100)}%`, background: i === peak ? 'var(--s1)' : 'color-mix(in srgb, var(--s1) 38%, var(--surface))' }" />
      </div>
    </div>
    <div class="mt-1 flex gap-1 text-[11px] text-ink-2"><span v-for="(l, i) in labels" :key="i" class="flex-1 text-center">{{ i % every === 0 ? l : '' }}</span></div>
  </div>
</template>
