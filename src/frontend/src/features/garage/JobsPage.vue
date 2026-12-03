<script setup lang="ts">
import { ClipboardList as EmptyClipboardList } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { CarFront, Plus } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Kbd from '../../shared/ui/Kbd.vue';
import Money from '../../shared/ui/Money.vue';
import NewJobSheet from './NewJobSheet.vue';
import { FLOW, stepOf, useJobs } from './garage.ts';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath } from '../../shared/api/query.ts';
import type { Job, JobStatus } from '../../shared/api/types.ts';
import { toast } from '../../shared/lib/toast.ts';
import { rank } from '../../shared/lib/keys.ts';
import { t } from '../../shared/i18n/index.ts';
import { useNow, formatAge, minutesSince } from '../../shared/lib/clock.ts';
import { usePaletteSource, useShortcuts } from '../../shared/lib/shortcuts.ts';

/** The workshop at a glance: one column per stage on a wide screen, stacked sections on a phone. */
const router = useRouter(), now = useNow();
const jobs = useJobs();
const creating = ref(false), q = ref('');
const shown = computed(() => rank(jobs.data.value ?? [], q.value, (j) => `${j.regNo} ${j.make ?? ''} ${j.model ?? ''} ${j.ownerName ?? ''} ${j.ownerPhone ?? ''} ${j.jobNo}`));
const columns = computed(() => FLOW.map((f) => ({ ...f, jobs: shown.value.filter((j) => j.status === f.status) })));
const BADGE = { neutral: 'bg-sunk text-ink-2', info: 'bg-info-soft text-info', accent: 'bg-accent-soft text-accent-strong', teal: 'bg-teal-soft text-teal', ok: 'bg-ok-soft text-ok' } as const;
const late = (j: { promisedAt: string | null }) => !!j.promisedAt && new Date(j.promisedAt).getTime() < now.value;
// Drag a card to another column to move the job. Backwards is one step; forwards goes through each stage in turn (so every stage is recorded and the estimate go-ahead is not skipped silently).
const dragId = ref<string | null>(null), overCol = ref<JobStatus | null>(null);
const move = useAction(async (i: { job: Job; to: JobStatus }) => {
  const from = stepOf(i.job.status), to = stepOf(i.to), dir = to > from ? 1 : -1;
  const patch = (status: JobStatus) => api('PATCH', outletPath(`/jobs/${i.job.id}`), { body: { status } });
  if (dir < 0) return patch(i.to);
  for (let s = from + 1; s <= to; s++) await patch(FLOW[s]!.status);
}, {
  optimistic: (qc, i) => {
    const k = outletKey('jobs', '/jobs'), prev = qc.getQueryData<Job[]>(k);
    qc.setQueryData<Job[]>(k, (prev ?? []).map((j) => (j.id === i.job.id ? { ...j, status: i.to } : j)));
    return () => qc.setQueryData(k, prev);
  },
  onSuccess: (_o, i) => toast(t('job.movedTo', { step: t(FLOW[stepOf(i.to)]!.label) })),
  invalidate: () => [outletKey('jobs'), outletKey('orders')],
});
function drop(to: JobStatus) {
  const job = jobs.data.value?.find((j) => j.id === dragId.value);
  dragId.value = overCol.value = null;
  if (job && job.status !== to) move.mutate({ job, to });
}
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => { creating.value = true; } }]);
usePaletteSource(() => [
  { id: 'act:newjob', label: t('job.new'), group: 'cp.actions' as const, hint: '@n', run: () => { creating.value = true; } },
  ...(jobs.data.value ?? []).map((j) => ({ id: `job:${j.id}`, label: `${j.regNo} · ${j.ownerName ?? ''}`, group: 'cp.go' as const, keywords: `${j.make ?? ''} ${j.model ?? ''} ${j.jobNo}`, run: () => { router.push(`/jobs/${j.id}`); } })),
]);
</script>

<template>
  <main class="page space-y-4">
    <div class="flex flex-wrap gap-3">
      <input v-model="q" class="field min-w-0 flex-1 basis-56" type="search" :placeholder="t('veh.search')" :aria-label="t('veh.search')" autocomplete="off" />
      <Btn variant="primary" @click="creating = true"><Plus class="size-5" aria-hidden="true" />{{ t('job.new') }}<Kbd keys="n" /></Btn>
    </div>
    <AsyncState :icon="EmptyClipboardList" :q="jobs" :is-empty="(d) => d.length === 0" :empty="t('job.empty')" :hint="t('job.emptyHint')">
      <template #empty><Btn variant="primary" class="mt-3" @click="creating = true"><Plus class="size-5" aria-hidden="true" />{{ t('job.new') }}</Btn></template>
      <div class="grid items-start gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        <section v-for="c in columns" :key="c.status" class="min-h-32 rounded-card transition lg:min-h-[60dvh] lg:rounded-none lg:border-l lg:border-line lg:pl-4 lg:[&:nth-child(3n+1)]:border-l-0 lg:[&:nth-child(3n+1)]:pl-0 2xl:[&:nth-child(n)]:border-l 2xl:[&:nth-child(n)]:pl-4 2xl:first:border-l-0 2xl:first:pl-0" :class="[c.jobs.length || dragId ? '' : 'hidden 2xl:block', overCol === c.status ? 'bg-accent-soft ring-2 ring-accent-strong' : '']" :aria-label="t(c.label)"
          @dragover.prevent="overCol = c.status" @dragleave="overCol === c.status && (overCol = null)" @drop.prevent="drop(c.status)">
          <h2 class="mb-2 flex items-center gap-2 font-semibold"><component :is="c.icon" class="size-5 text-ink-2" aria-hidden="true" />{{ t(c.label) }}<span class="num rounded-full bg-sunk px-2 text-sm text-ink-2">{{ c.jobs.length }}</span></h2>
          <ul class="space-y-2">
            <li v-for="j in c.jobs" :key="j.id">
              <button type="button" draggable="true" class="card w-full cursor-grab space-y-1 p-3 text-left transition active:scale-[.99]" :class="[dragId === j.id ? 'opacity-40' : '', late(j) ? '!border-danger' : '']" @dragstart="dragId = j.id; ($event.dataTransfer as DataTransfer).effectAllowed = 'move'" @dragend="dragId = overCol = null" @click="router.push(`/jobs/${j.id}`)">
                <span class="flex items-center justify-between gap-2"><span class="flex min-w-0 items-center gap-1.5"><span class="grid size-7 shrink-0 place-items-center rounded-full" :class="BADGE[c.tone]" aria-hidden="true"><CarFront class="size-4" /></span><span class="num whitespace-nowrap text-base font-bold" :title="j.regNo">{{ j.regNo }}</span></span><span class="num shrink-0 text-sm text-ink-2">#{{ j.jobNo }}</span></span>
                <span class="block truncate text-sm">{{ [[j.make, j.model].filter(Boolean).join(' '), j.ownerName].filter(Boolean).join(' · ') }}</span>
                <span v-if="j.complaint" class="line-clamp-2 block text-sm text-ink-2">{{ j.complaint }}</span>
                <span class="flex items-center justify-between gap-2 pt-1">
                  <Chip v-if="late(j)" tone="danger">{{ t('job.late') }}</Chip><span v-else class="num text-sm text-ink-2">{{ formatAge(minutesSince(j.createdAt, now)) }}</span>
                  <Money v-if="j.subtotalPaise" :paise="j.subtotalPaise" class="font-semibold" />
                </span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </AsyncState>
    <NewJobSheet :open="creating" @close="creating = false" />
  </main>
</template>
