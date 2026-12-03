<script setup lang="ts" generic="T extends string | number">
import { computed, ref, type Component } from 'vue';
import { Check, ChevronDown } from 'lucide-vue-next';
import Segmented from './Segmented.vue';
import Sheet from './Sheet.vue';

/**
 * A Segmented row that becomes a dropdown on phones, where a long row would have to be scrolled sideways.
 * The phone version names what is being chosen, shows the choice, and lists the options in a bottom sheet with thumb-sized rows.
 * `label` is both that name and the sheet title. A choice other than `neutral` is tinted, so an applied filter is never missed.
 */
const props = defineProps<{ modelValue: T; options: { value: T; label: string }[]; label: string; icon: Component; neutral?: T }>();
const emit = defineEmits<{ 'update:modelValue': [v: T] }>();

const open = ref(false);
const current = computed(() => props.options.find((o) => o.value === props.modelValue)?.label ?? '');
const applied = computed(() => props.neutral !== undefined && props.modelValue !== props.neutral);
const pick = (v: T) => { open.value = false; emit('update:modelValue', v); };
</script>

<template>
  <div>
    <button type="button" class="flex min-h-14 w-full items-center gap-3 rounded-ctl border px-3 text-left text-ink transition active:scale-[.99] sm:hidden"
      :class="applied ? 'border-accent-strong bg-accent-soft' : 'border-line bg-surface'" aria-haspopup="dialog" :aria-expanded="open" @click="open = true">
      <component :is="icon" class="size-5 shrink-0" :class="applied ? 'text-accent-strong' : 'text-ink-2'" aria-hidden="true" />
      <span class="min-w-0 flex-1 leading-tight">
        <span class="block truncate text-xs font-medium text-ink-2">{{ label }}</span>
        <span class="block truncate font-semibold">{{ current }}</span>
      </span>
      <ChevronDown class="size-5 shrink-0 text-ink-2 transition-transform" :class="{ 'rotate-180': open }" aria-hidden="true" />
    </button>
    <Sheet :open="open" :title="label" @close="open = false">
      <ul class="space-y-1">
        <li v-for="o in options" :key="String(o.value)">
          <button type="button" class="flex min-h-12 w-full items-center justify-between gap-3 rounded-ctl px-3 text-left transition"
            :class="o.value === modelValue ? 'bg-accent-soft font-semibold text-accent-strong' : 'hover:bg-sunk active:bg-sunk'"
            :aria-current="o.value === modelValue || undefined" :autofocus="o.value === modelValue || undefined" @click="pick(o.value)">
            <span>{{ o.label }}</span>
            <Check v-if="o.value === modelValue" class="size-5 shrink-0" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </Sheet>
    <div class="hidden overflow-x-auto sm:block"><Segmented :model-value="modelValue" :options="options" :label="label" @update:model-value="emit('update:modelValue', $event)" /></div>
  </div>
</template>
