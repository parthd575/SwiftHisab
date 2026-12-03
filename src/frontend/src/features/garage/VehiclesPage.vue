<script setup lang="ts">
import { CarFront as EmptyCarFront } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { CarFront, Plus } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Money from '../../shared/ui/Money.vue';
import NewJobSheet from './NewJobSheet.vue';
import { useVehicles } from './garage.ts';
import type { Vehicle } from '../../shared/api/types.ts';
import { rank } from '../../shared/lib/keys.ts';
import { t } from '../../shared/i18n/index.ts';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';

/** Every vehicle the workshop has seen, with its service history. */
const router = useRouter();
const list = useVehicles();
const q = ref(''), starting = ref<Vehicle | null | 'blank'>(null);
const rows = computed(() => rank(list.data.value ?? [], q.value, (x) => `${x.regNo} ${x.make ?? ''} ${x.model ?? ''} ${x.ownerName ?? ''} ${x.ownerPhone ?? ''}`));
const date = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => { starting.value = 'blank'; } }]);
</script>

<template>
  <main class="page space-y-4">
    <div class="flex flex-wrap gap-3">
      <input v-model="q" class="field min-w-0 flex-1 basis-56" type="search" :placeholder="t('veh.search')" :aria-label="t('veh.search')" autocomplete="off" />
      <Btn variant="primary" @click="starting = 'blank'"><Plus class="size-5" aria-hidden="true" />{{ t('job.new') }}<Kbd keys="n" /></Btn>
    </div>
    <AsyncState :icon="EmptyCarFront" :q="list" :is-empty="() => rows.length === 0" :empty="t('veh.none')">
      <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        <ListRow v-for="x in rows" :key="x.id" @open="router.push(`/vehicles/${x.id}`)">
          <CarFront class="size-6 shrink-0 text-ink-2" aria-hidden="true" />
          <span class="min-w-0 flex-1"><span class="num block text-lg font-bold">{{ x.regNo }}</span>
            <span class="block truncate text-sm text-ink-2">{{ [[x.make, x.model].filter(Boolean).join(' '), x.ownerName].filter(Boolean).join(' · ') }}</span></span>
        </ListRow>
      </ul>
    </AsyncState>

    <NewJobSheet :open="!!starting" :vehicle="starting === 'blank' ? null : starting" @close="starting = null" />
  </main>
</template>
