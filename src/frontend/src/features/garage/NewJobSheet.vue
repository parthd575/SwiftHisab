<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { CarFront, Plus } from 'lucide-vue-next';
import Sheet from '../../shared/ui/Sheet.vue';
import Btn from '../../shared/ui/Btn.vue';
import Field from '../../shared/ui/Field.vue';
import { rank } from '../../shared/lib/keys.ts';
import { t } from '../../shared/i18n/index.ts';
import type { Vehicle } from '../../shared/api/types.ts';
import { useCreateJob, useCreateVehicle, useVehicles } from './garage.ts';

/** Check a vehicle in: find it by registration (or add it with its owner), note the odometer and the complaint, and the job opens. */
const props = defineProps<{ open: boolean; vehicle?: Vehicle | null }>();
const emit = defineEmits<{ close: [] }>();
const router = useRouter();
const all = useVehicles(), createVehicle = useCreateVehicle(), createJob = useCreateJob();
const step = ref<'vehicle' | 'new' | 'details'>('vehicle');
const q = ref(''), picked = ref<Vehicle | null>(null), err = ref('');
const v = reactive({ regNo: '', make: '', model: '', owner: '', phone: '' });
const d = reactive({ km: '', complaint: '', readyBy: '' });

watch(() => props.open, (o) => {
  if (!o) return;
  q.value = ''; err.value = ''; Object.assign(v, { regNo: '', make: '', model: '', owner: '', phone: '' }); Object.assign(d, { km: '', complaint: '', readyBy: '' });
  picked.value = props.vehicle ?? null; step.value = picked.value ? 'details' : 'vehicle';
});
// Each step puts the cursor in its first field (the sheet itself only does this when it opens).
watch(step, async () => { await nextTick(); document.querySelector<HTMLElement>('dialog[open] [autofocus]:not([tabindex="-1"])')?.focus(); });
const shown = computed(() => rank(all.data.value ?? [], q.value, (x) => `${x.regNo} ${x.make ?? ''} ${x.model ?? ''} ${x.ownerName ?? ''} ${x.ownerPhone ?? ''}`).slice(0, 20));
function startNew() { step.value = 'new'; v.regNo = q.value.trim(); }
function saveVehicle() {
  if (v.regNo.replace(/[^A-Za-z0-9]/g, '').length < 4) { err.value = t('veh.badReg'); return; }
  if (!v.owner.trim()) { err.value = t('err.required'); return; }
  if (v.phone && !/^[0-9+]{8,15}$/.test(v.phone)) { err.value = t('cust.badPhone'); return; }
  err.value = '';
  createVehicle.mutate({ regNo: v.regNo, ...(v.make ? { make: v.make } : {}), ...(v.model ? { model: v.model } : {}), owner: { name: v.owner.trim(), ...(v.phone ? { phone: v.phone } : {}) } },
    { onSuccess: (x) => { picked.value = x; step.value = 'details'; } });
}
function openJob() {
  if (!picked.value) return;
  createJob.mutate({ vehicleId: picked.value.id, ...(d.km ? { odometerKm: Number(d.km) } : {}), ...(d.complaint ? { complaint: d.complaint } : {}), ...(d.readyBy ? { promisedAt: new Date(d.readyBy).toISOString() } : {}) },
    { onSuccess: (j) => { emit('close'); router.push(`/jobs/${j.id}`); } });
}
</script>

<template>
  <Sheet :open="open" :title="t('job.new')" @close="emit('close')">
    <div v-if="step === 'vehicle'" class="space-y-3">
      <input v-model="q" class="field" type="search" :placeholder="t('veh.search')" :aria-label="t('veh.search')" autocomplete="off" autofocus />
      <ul class="max-h-[45dvh] space-y-1 overflow-y-auto">
        <li v-for="x in shown" :key="x.id">
          <button type="button" class="flex min-h-14 w-full items-center gap-3 rounded-ctl px-3 text-left hover:bg-sunk" @click="picked = x; step = 'details'">
            <CarFront class="size-5 shrink-0 text-ink-2" aria-hidden="true" />
            <span class="min-w-0 flex-1"><span class="num block font-semibold">{{ x.regNo }}</span><span class="block truncate text-sm text-ink-2">{{ [[x.make, x.model].filter(Boolean).join(' '), x.ownerName].filter(Boolean).join(' · ') }}</span></span>
          </button>
        </li>
        <li v-if="!shown.length" class="p-4 text-center text-ink-2">{{ t('veh.none') }}</li>
      </ul>
      <Btn variant="primary" class="w-full" @click="startNew"><Plus class="size-5" aria-hidden="true" />{{ t('veh.new') }}</Btn>
    </div>

    <form v-else-if="step === 'new'" class="space-y-4" novalidate @submit.prevent="saveVehicle">
      <Field :label="t('veh.reg')" required v-slot="{ id }"><input :id="id" v-model="v.regNo" class="field num uppercase" maxlength="20" autocomplete="off" autocapitalize="characters" autofocus /></Field>
      <div class="grid grid-cols-2 gap-3">
        <Field :label="t('veh.make')" v-slot="{ id }"><input :id="id" v-model="v.make" class="field" maxlength="60" autocomplete="off" /></Field>
        <Field :label="t('veh.model')" v-slot="{ id }"><input :id="id" v-model="v.model" class="field" maxlength="60" autocomplete="off" /></Field>
        <Field :label="t('veh.owner')" required v-slot="{ id }"><input :id="id" v-model="v.owner" class="field" maxlength="100" autocomplete="off" /></Field>
        <Field :label="t('cust.phone')" v-slot="{ id }"><input :id="id" v-model="v.phone" class="field num" inputmode="tel" maxlength="15" autocomplete="off" /></Field>
      </div>
      <p v-if="err" class="text-sm text-danger" role="alert">{{ err }}</p>
      <div class="grid grid-cols-2 gap-2"><Btn @click="step = 'vehicle'">{{ t('common.back') }}</Btn><Btn type="submit" variant="primary" :loading="createVehicle.isPending.value">{{ t('common.save') }}</Btn></div>
    </form>

    <form v-else class="space-y-4" novalidate @submit.prevent="openJob">
      <p class="flex items-center gap-3 rounded-ctl bg-sunk p-3"><CarFront class="size-6 shrink-0 text-accent-strong" aria-hidden="true" /><span><span class="num block text-lg font-bold">{{ picked?.regNo }}</span><span class="text-sm text-ink-2">{{ [[picked?.make, picked?.model].filter(Boolean).join(' '), picked?.ownerName].filter(Boolean).join(' · ') }}</span></span></p>
      <Field :label="t('job.odometer')" v-slot="{ id }"><input :id="id" v-model="d.km" class="field num" inputmode="numeric" maxlength="7" autocomplete="off" autofocus /></Field>
      <Field :label="t('job.complaint')" :hint="t('job.complaintHint')" v-slot="{ id }"><textarea :id="id" v-model="d.complaint" class="field min-h-24" maxlength="500" /></Field>
      <Field :label="t('job.readyBy')" v-slot="{ id }"><input :id="id" v-model="d.readyBy" class="field" type="datetime-local" /></Field>
      <Btn type="submit" variant="primary" lg class="w-full" :loading="createJob.isPending.value">{{ t('job.open') }}</Btn>
    </form>
  </Sheet>
</template>
