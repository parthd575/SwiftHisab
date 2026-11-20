<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, ArrowRight, Check, Pencil, Phone, Undo2 } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Field from '../../shared/ui/Field.vue';
import FormSheet from '../../shared/ui/FormSheet.vue';
import SellDesk from '../sell/SellDesk.vue';
import { FLOW, metaOf, stepOf, useEditJob, useJob } from './garage.ts';
import { t } from '../../shared/i18n/index.ts';
import { toast } from '../../shared/lib/toast.ts';
import { useBackKey } from '../../shared/lib/shortcuts.ts';

/** One job card: the vehicle and its stage on top, then the same search-and-bill desk as a shop counter for labour and parts. */
const props = defineProps<{ id: string }>();
const router = useRouter();
const q = useJob(() => props.id);
const edit = useEditJob(() => props.id);
const job = computed(() => q.data.value?.job);
const step = computed(() => (job.value ? stepOf(job.value.status) : -1));
const next = computed(() => FLOW[step.value + 1]);
const prev = computed(() => (step.value > 0 ? FLOW[step.value - 1] : undefined));
const open = computed(() => step.value >= 0);

const editing = ref(false), f = reactive({ km: '', complaint: '', readyBy: '' });
watch(editing, (e) => {
  const j = job.value; if (!e || !j) return;
  Object.assign(f, { km: j.odometerKm != null ? String(j.odometerKm) : '', complaint: j.complaint ?? '', readyBy: j.promisedAt ? new Date(new Date(j.promisedAt).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '' });
});
const move = (status: string) => edit.mutate({ status }, { onSuccess: () => toast(t('job.moved')) });
const save = () => edit.mutate({ ...(f.km ? { odometerKm: Number(f.km) } : {}), complaint: f.complaint, promisedAt: f.readyBy ? new Date(f.readyBy).toISOString() : null }, { onSuccess: () => { editing.value = false; toast(t('mg.saved')); } });
useBackKey(() => router.push('/jobs'), 'sc.g.order');
</script>

<template>
  <AsyncState :q="q">
    <template #default="{ data }">
      <SellDesk :id="data.job.orderId" mode="job">
        <template #top>
          <button type="button" class="btn btn-ghost -ml-3 w-fit" @click="router.push('/jobs')"><ArrowLeft class="size-5" aria-hidden="true" />{{ t('nav.jobs') }}</button>
          <section class="card space-y-3 p-4">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="flex items-baseline gap-2"><span class="num text-2xl font-bold">{{ data.job.regNo }}</span><span class="num text-ink-2">#{{ data.job.jobNo }}</span></p>
                <p class="truncate text-ink-2">{{ [data.job.make, data.job.model].filter(Boolean).join(' ') }}<template v-if="data.job.odometerKm != null"> · <span class="num">{{ data.job.odometerKm.toLocaleString('en-IN') }} km</span></template></p>
                <p class="flex flex-wrap items-center gap-2"><span class="font-medium">{{ data.job.ownerName }}</span>
                  <a v-if="data.job.ownerPhone" :href="`tel:${data.job.ownerPhone}`" class="num inline-flex items-center gap-1 text-accent-strong underline"><Phone class="size-4" aria-hidden="true" />{{ data.job.ownerPhone }}</a></p>
              </div>
              <div class="flex items-center gap-2">
                <Chip :tone="metaOf(data.job.status).tone" :icon="metaOf(data.job.status).icon">{{ t(metaOf(data.job.status).label) }}</Chip>
                <Btn v-if="open" variant="ghost" :aria-label="t('common.edit')" @click="editing = true"><Pencil class="size-5" aria-hidden="true" /></Btn>
              </div>
            </div>
            <p v-if="data.job.complaint" class="rounded-ctl bg-sunk p-3 text-sm">{{ data.job.complaint }}</p>
            <ol v-if="open" class="flex gap-1" :aria-label="t('job.progress')">
              <li v-for="(s, i) in FLOW" :key="s.status" class="h-1.5 flex-1 rounded-full" :class="i <= step ? 'bg-accent' : 'bg-sunk'" :title="t(s.label)" />
            </ol>
            <div v-if="open" class="grid gap-2" :class="prev ? 'grid-cols-[auto_1fr]' : ''">
              <Btn v-if="prev" :aria-label="`${t('job.back')}: ${t(prev.label)}`" :loading="edit.isPending.value" @click="move(prev.status)"><Undo2 class="size-5" aria-hidden="true" /></Btn>
              <Btn v-if="next" variant="primary" :loading="edit.isPending.value" @click="move(next.status)">{{ t('job.next', { step: t(next.label) }) }}<ArrowRight class="size-5" aria-hidden="true" /></Btn>
              <p v-else class="flex items-center gap-2 text-ok"><Check class="size-5" aria-hidden="true" />{{ t('job.readyHint') }}</p>
            </div>
          </section>
        </template>
      </SellDesk>
      <FormSheet :open="editing" :title="t('job.edit')" :busy="edit.isPending.value" @close="editing = false" @submit="save">
        <Field :label="t('job.odometer')" v-slot="{ id }"><input :id="id" v-model="f.km" class="field num" inputmode="numeric" maxlength="7" autocomplete="off" /></Field>
        <Field :label="t('job.complaint')" v-slot="{ id }"><textarea :id="id" v-model="f.complaint" class="field min-h-24" maxlength="500" /></Field>
        <Field :label="t('job.readyBy')" v-slot="{ id }"><input :id="id" v-model="f.readyBy" class="field" type="datetime-local" /></Field>
      </FormSheet>
    </template>
  </AsyncState>
</template>
