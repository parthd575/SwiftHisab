<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, CarFront, Phone, Plus } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Money from '../../shared/ui/Money.vue';
import NewJobSheet from '../garage/NewJobSheet.vue';
import JobItem from './JobItem.vue';
import { useVehicleHistory } from './history.ts';
import { dateOnly } from './format.ts';
import { t } from '../../shared/i18n/index.ts';
import { useBackKey } from '../../shared/lib/shortcuts.ts';
import type { Vehicle } from '../../shared/api/types.ts';

/** A vehicle's whole service history: every visit, what each cost, and the totals across the years. */
const props = defineProps<{ id: string }>();
const router = useRouter();
const q = useVehicleHistory(() => props.id);
const starting = ref(false);
const back = () => (window.history.length > 1 ? router.back() : void router.push('/vehicles'));
useBackKey(back, 'sc.g.global');
const asVehicle = computed<Vehicle | null>(() => (q.data.value ? ({ id: q.data.value.vehicle.id, regNo: q.data.value.vehicle.regNo, make: q.data.value.vehicle.make, model: q.data.value.vehicle.model, year: q.data.value.vehicle.year, customerId: q.data.value.vehicle.customerId, ownerName: q.data.value.vehicle.ownerName, ownerPhone: q.data.value.vehicle.ownerPhone, lastJobAt: q.data.value.stats.lastVisit } as unknown as Vehicle) : null));
</script>

<template>
  <main class="page space-y-4">
    <button type="button" class="btn btn-ghost -ml-3 w-fit" @click="back"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('nav.vehicles') }}</button>
    <AsyncState :icon="CarFront" :q="q" :is-empty="() => false" :empty="t('veh.none')">
      <template #default="{ data: d }">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <h1 class="num text-2xl font-bold">{{ d.vehicle.regNo }}</h1>
            <p class="text-ink-2">{{ [d.vehicle.make, d.vehicle.model, d.vehicle.year].filter(Boolean).join(' ') }}</p>
            <p v-if="d.vehicle.ownerName" class="flex flex-wrap items-center gap-2"><button v-if="d.vehicle.customerId" type="button" class="font-medium hover:underline" @click="router.push(`/customers/${d.vehicle.customerId}`)">{{ d.vehicle.ownerName }}</button><span v-else class="font-medium">{{ d.vehicle.ownerName }}</span>
              <a v-if="d.vehicle.ownerPhone" :href="`tel:${d.vehicle.ownerPhone}`" class="num inline-flex items-center gap-1 text-accent-strong underline"><Phone class="size-4" aria-hidden="true" />{{ d.vehicle.ownerPhone }}</a></p>
          </div>
          <Btn variant="primary" @click="starting = true"><Plus class="size-5" aria-hidden="true" />{{ t('job.new') }}</Btn>
        </header>

        <dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('hist.visits') }}</dt><dd class="num text-2xl font-bold">{{ d.stats.visits }}</dd></div>
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('hist.spent') }}</dt><dd class="text-2xl font-bold"><Money :paise="d.stats.spentPaise" /></dd></div>
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('hist.avgBill') }}</dt><dd class="text-2xl font-bold"><Money :paise="d.stats.averagePaise" /></dd></div>
          <div class="card p-4"><dt class="text-sm text-ink-2">{{ t('hist.lastVisit') }}</dt><dd class="font-semibold">{{ d.stats.lastVisit ? dateOnly(d.stats.lastVisit) : '—' }}</dd>
            <dd v-if="d.stats.lastOdometerKm != null" class="num text-sm text-ink-2">{{ d.stats.lastOdometerKm.toLocaleString('en-IN') }} km</dd></div>
        </dl>

        <h2 class="text-lg font-semibold">{{ t('veh.history') }}</h2>
        <ul v-if="d.jobs.length" class="grid gap-2 lg:grid-cols-2"><JobItem v-for="j in d.jobs" :key="j.id" :j="j" hide-vehicle /></ul>
        <p v-else class="card p-6 text-center text-ink-2">{{ t('veh.noHistory') }}</p>
      </template>
    </AsyncState>
    <NewJobSheet :open="starting" :vehicle="asVehicle" @close="starting = false" />
  </main>
</template>
