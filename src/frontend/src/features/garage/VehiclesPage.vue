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
import Sheet from '../../shared/ui/Sheet.vue';
import NewJobSheet from './NewJobSheet.vue';
import { metaOf, useVehicle, useVehicles } from './garage.ts';
import type { Vehicle } from '../../shared/api/types.ts';
import { rank } from '../../shared/lib/keys.ts';
import { t } from '../../shared/i18n/index.ts';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';

/** Every vehicle the workshop has seen, with its service history. */
const router = useRouter();
const list = useVehicles();
const q = ref(''), openId = ref<string | null>(null), starting = ref<Vehicle | null | 'blank'>(null);
const detail = useVehicle(() => openId.value);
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
        <ListRow v-for="x in rows" :key="x.id" @open="openId = x.id">
          <CarFront class="size-6 shrink-0 text-ink-2" aria-hidden="true" />
          <span class="min-w-0 flex-1"><span class="num block text-lg font-bold">{{ x.regNo }}</span>
            <span class="block truncate text-sm text-ink-2">{{ [x.make, x.model].filter(Boolean).join(' ') }} · {{ x.ownerName }}</span></span>
        </ListRow>
      </ul>
    </AsyncState>

    <Sheet :open="!!openId" :title="detail.data.value?.regNo ?? t('nav.vehicles')" @close="openId = null">
      <AsyncState :q="detail">
        <template #default="{ data: v }">
          <div class="space-y-4">
            <p class="text-ink-2">{{ [v.make, v.model, v.year].filter(Boolean).join(' ') }}<br><span class="font-medium text-ink">{{ v.ownerName }}</span> <a v-if="v.ownerPhone" :href="`tel:${v.ownerPhone}`" class="num text-accent-strong underline">{{ v.ownerPhone }}</a></p>
            <Btn variant="primary" lg class="w-full" @click="starting = v; openId = null">{{ t('job.new') }}</Btn>
            <h3 class="font-semibold">{{ t('veh.history') }}</h3>
            <ul class="max-h-[40dvh] divide-y divide-line overflow-y-auto">
              <li v-for="j in v.jobs" :key="j.id">
                <button type="button" class="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left" @click="router.push(`/jobs/${j.id}`)">
                  <span class="min-w-0"><span class="num block text-sm text-ink-2">#{{ j.jobNo }} · {{ date(j.createdAt) }}<template v-if="j.odometerKm != null"> · {{ j.odometerKm.toLocaleString('en-IN') }} km</template></span>
                    <span class="line-clamp-1 block">{{ j.complaint ?? '–' }}</span></span>
                  <span class="flex shrink-0 flex-col items-end gap-1"><Chip :tone="metaOf(j.status).tone" :icon="metaOf(j.status).icon">{{ t(metaOf(j.status).label) }}</Chip><Money v-if="j.totalPaise" :paise="j.totalPaise" class="font-semibold" /></span>
                </button>
              </li>
              <li v-if="!v.jobs.length" class="py-4 text-center text-ink-2">{{ t('veh.noHistory') }}</li>
            </ul>
          </div>
        </template>
      </AsyncState>
    </Sheet>
    <NewJobSheet :open="!!starting" :vehicle="starting === 'blank' ? null : starting" @close="starting = null" />
  </main>
</template>
