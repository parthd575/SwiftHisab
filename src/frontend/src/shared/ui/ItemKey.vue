<script setup lang="ts">
import type { Component } from 'vue';
import { deptStyle } from '../lib/department.ts';
import Money from './Money.vue';

/** One product on the till: the whole card adds the item. `count` is how many are already on the bill. Small extra controls go in `actions`. */
defineProps<{ name: string; icon: Component; paise: number; unit?: string; hue?: number; count?: number | string; disabled?: boolean; faded?: boolean }>();
defineEmits<{ press: []; keydown: [e: KeyboardEvent] }>();
</script>

<template>
  <!-- Two short rows, no empty space: picture and name, then price with stock or extra buttons. The count takes the picture's place. -->
  <li class="card relative flex min-h-24 transition-transform has-[[data-nav]:active]:scale-[.97]" :class="[count ? 'dept-on' : 'border-2', disabled ? 'opacity-55' : '']" :style="deptStyle(faded ? undefined : hue)">
    <button type="button" data-nav class="flex min-w-0 flex-1 flex-col justify-between gap-1 rounded-card p-2 text-left" :disabled="disabled" @click="$emit('press')" @keydown="$emit('keydown', $event)">
      <span class="flex min-h-10 w-full items-center gap-2">
        <span class="relative shrink-0">
          <span v-if="count" :key="count" class="tick dept-count num grid h-7 min-w-7 place-items-center rounded-lg px-1 text-base font-bold">{{ count }}</span>
          <span v-else class="dept grid size-7 place-items-center rounded-lg" :class="faded && 'opacity-50'" aria-hidden="true"><component :is="icon" class="size-4" /></span>
          <span v-if="$slots.mark" class="absolute -bottom-2 -right-1.5 flex rounded-sm bg-surface"><slot name="mark" /></span>
        </span>
        <span class="line-clamp-2 min-w-0 flex-1 font-semibold leading-5 [overflow-wrap:anywhere]" :class="faded && 'text-ink-2'" :title="name">{{ name }}</span>
      </span>
      <span class="flex min-h-7 w-full items-baseline gap-2">
        <span class="num flex min-w-0 flex-1 items-baseline" :class="faded && 'text-ink-2'"><Money :paise="paise" class="text-xl font-bold leading-7" /><span v-if="unit" class="min-w-0 truncate text-sm text-ink-2">/{{ unit }}</span></span>
        <slot name="note" />
      </span>
      <slot name="foot" />
    </button>
    <span v-if="$slots.actions" class="absolute bottom-0 right-0 flex"><slot name="actions" /></span>
  </li>
</template>
