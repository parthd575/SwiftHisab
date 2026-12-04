<script setup lang="ts">
import type { PrintSettings } from '@pos/shared';
import type { Kot } from '../api/types.ts';
import { slipStyle } from './slip.ts';

/** Kitchen ticket. Big and plain: the cook reads quantity, dish and dietary notes at a glance. */
defineProps<{ kot: Kot & { stationName?: string }; tableName?: string | null; print: PrintSettings }>();
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
</script>

<template>
  <div class="slip" :style="{ ...slipStyle(print), fontSize: print.kotFont === 'large' ? '15px' : '12px' }">
    <div class="flex items-baseline justify-between border-b border-black pb-1"><span class="text-[1.3em] font-bold">KOT #{{ kot.kotNumber }}</span><span>{{ time(kot.createdAt) }}</span></div>
    <p class="font-bold">{{ tableName ?? kot.tableName ?? kot.channel }}<template v-if="kot.stationName"> · {{ kot.stationName }}</template></p>
    <ul class="mt-1 space-y-1">
      <li v-for="i in kot.items" :key="i.id">
        <p class="font-bold">{{ i.qty }} × {{ i.name }}</p>
        <p v-if="i.modifiers.length" class="pl-3 font-bold uppercase">{{ i.modifiers.map((m) => m.name).join(' · ') }}</p>
        <p v-if="i.note" class="pl-3">» {{ i.note }}</p>
      </li>
    </ul>
  </div>
</template>
