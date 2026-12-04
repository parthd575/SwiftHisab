<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Clock, Printer, TriangleAlert, Volume2 } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import VegMark from '../../shared/ui/VegMark.vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Kot, KotStatus } from '../../shared/api/types.ts';
import { formatAge, minutesSince, useNow } from '../../shared/lib/clock.ts';
import { t } from '../../shared/i18n/index.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { vRoving } from '../../shared/lib/roving.ts';
import { useBackKey, useShortcuts } from '../../shared/lib/shortcuts.ts';
import { printKots } from '../../shared/print/print.ts';

const router = useRouter();
const now = useNow();
const { settings } = useOutletRecord();
const station = ref('');
const stations = useOutletQuery<{ id: string; name: string }[]>(() => '/stations', { stale: 60_000 });
const path = computed(() => `/kots?status=pending,preparing,ready${station.value ? `&stationId=${station.value}` : ''}`);
const kots = useOutletQuery<Kot[]>(() => path.value, { live: 3000 });

const COLUMNS: { status: KotStatus; label: 'kds.start' | 'kds.ready' | 'kds.served'; title: 'kds.col.new' | 'kds.col.preparing' | 'kds.col.ready'; next: KotStatus }[] = [
  { status: 'pending', label: 'kds.start', title: 'kds.col.new', next: 'preparing' },
  { status: 'preparing', label: 'kds.ready', title: 'kds.col.preparing', next: 'ready' },
  { status: 'ready', label: 'kds.served', title: 'kds.col.ready', next: 'served' },
];
const by = (s: KotStatus) => (kots.data.value ?? []).filter((k) => k.status === s);

const advance = useAction((i: { kot: Kot; next: KotStatus }, key) => api('PATCH', outletPath(`/kots/${i.kot.id}/status`), { body: { status: i.next }, key }), {
  optimistic: (qc, i) => {
    const k = outletKey('kots', path.value); const prev = qc.getQueryData<Kot[]>(k);
    qc.setQueryData<Kot[]>(k, (prev ?? []).map((x) => (x.id === i.kot.id ? { ...x, status: i.next } : x)).filter((x) => x.status !== 'served'));
    return () => qc.setQueryData(k, prev);
  },
  invalidate: () => [outletKey('kots')],
});

// Age drives urgency. Only the ticket's header bar changes, so a wall of late tickets can still be read.
const urgency = (k: Kot) => {
  const m = minutesSince(k.createdAt, now.value), { warnMin, lateMin } = settings.value.kitchen;
  if (m >= lateMin) return { m, late: true, icon: TriangleAlert, head: 'bg-danger-soft text-danger' };
  if (m >= warnMin) return { m, late: false, icon: Clock, head: 'bg-accent-soft text-accent-strong' };
  return { m, late: false, icon: Clock, head: 'bg-sunk text-ink' };
};
const isJain = (m: { kind: string; name: string }) => m.kind === 'dietary' || /jain/i.test(m.name);

// New-ticket chime: browsers only allow audio after a tap, so the toggle doubles as the unlock.
const sound = ref(false);
let ctx: AudioContext | undefined;
function beep() { if (!sound.value) return; ctx ??= new AudioContext(); const o = ctx.createOscillator(); o.connect(ctx.destination); o.frequency.value = 880; o.start(); o.stop(ctx.currentTime + 0.25); }
const seen = new Set<string>(); let primed = false;
watch(() => kots.data.value, (d) => { if (!d) return; let fresh = false; for (const k of d) if (!seen.has(k.id)) { seen.add(k.id); fresh = true; } if (primed && fresh) beep(); primed = true; });

// [ and ] cycle kitchen stations; arrows move between tickets and Enter advances the focused one.
function cycle(d: 1 | -1) {
  const ids = ['', ...(stations.data.value ?? []).map((s) => s.id)];
  station.value = ids[(ids.indexOf(station.value) + d + ids.length) % ids.length]!;
}
useShortcuts([
  { keys: ']', label: 'sc.station', group: 'sc.g.kitchen', run: () => cycle(1) },
  { keys: '[', label: 'sc.station', group: 'sc.g.kitchen', run: () => cycle(-1) },
]);
useBackKey(() => router.push('/floor'), 'sc.g.kitchen');

let lock: WakeLockSentinel | undefined;
onMounted(async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* unsupported */ } });
onBeforeUnmount(() => lock?.release());
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-sunk">
    <header class="border-b border-line bg-surface flex items-center gap-2 px-2 py-1.5">
      <Btn variant="ghost" :aria-label="t('common.back')" @click="router.push('/floor')"><ArrowLeft class="size-6" aria-hidden="true" /></Btn>
      <div class="flex min-w-0 flex-1 gap-2 overflow-x-auto" role="tablist">
        <Btn role="tab" :aria-selected="!station" :variant="!station ? 'selected' : 'secondary'" class="shrink-0" @click="station = ''">{{ t('kds.all') }}</Btn>
        <Btn v-for="s in stations.data.value ?? []" :key="s.id" role="tab" :aria-selected="station === s.id" :variant="station === s.id ? 'selected' : 'secondary'" class="shrink-0" @click="station = s.id">{{ s.name }}</Btn>
      </div>
      <Btn :variant="sound ? 'selected' : 'secondary'" :aria-pressed="sound" :aria-label="t('kds.sound')" @click="sound = !sound; beep()"><Volume2 class="size-5" aria-hidden="true" /></Btn>
    </header>

    <main v-roving="'[data-nav]'" class="flex-1 p-3">
      <h1 class="sr-only">{{ t('nav.kitchen') }}</h1>
      <AsyncState :q="kots" :is-empty="(d) => d.length === 0" :empty="t('kds.empty')">
        <div class="grid items-start gap-3 md:grid-cols-3">
          <section v-for="c in COLUMNS" :key="c.status" :aria-label="t(c.title)">
            <h2 class="mb-2 flex items-baseline gap-2 text-xl font-bold">{{ t(c.title) }}<span class="num font-normal text-ink-2">{{ by(c.status).length }}</span></h2>
            <TransitionGroup tag="div" name="line" class="relative space-y-3">
              <article v-for="k in by(c.status)" :key="k.id" class="overflow-hidden rounded-card bg-surface shadow-[var(--lift)]">
                <header class="flex items-center gap-2 py-1.5 pl-3 pr-1" :class="urgency(k).head">
                  <h3 class="min-w-0 flex-1 font-display text-2xl font-bold">{{ k.tableName ?? k.channel }} <span class="num text-lg font-medium">#{{ k.kotNumber }}</span></h3>
                  <span class="num flex shrink-0 items-center gap-1.5 text-xl font-bold"><component :is="urgency(k).icon" class="size-5" aria-hidden="true" /><span v-if="urgency(k).late" class="sr-only">{{ t('job.late') }}</span>{{ formatAge(urgency(k).m) }}</span>
                  <button type="button" class="btn !min-h-11 !min-w-11 shrink-0 !px-0" :aria-label="t('print.kot')" @click="printKots([k], k.tableName)"><Printer class="size-5" aria-hidden="true" /></button>
                </header>
                <ul class="space-y-2 p-3">
                  <li v-for="i in k.items" :key="i.id" class="flex items-start gap-2 text-xl">
                    <VegMark :type="i.vegType" class="mt-1.5" />
                    <div><p class="font-semibold"><span class="num">{{ i.qty }}×</span> {{ i.name }}</p>
                      <div class="flex flex-wrap gap-1"><Chip v-for="m in i.modifiers" :key="m.id" :tone="isJain(m) ? 'ok' : 'neutral'" class="!text-base !font-bold">{{ m.name }}</Chip></div>
                      <p v-if="i.note" class="mt-1 rounded bg-accent-soft px-2 text-lg text-accent-strong">{{ i.note }}</p></div>
                  </li>
                </ul>
                <div class="tear p-2 [--behind:var(--sunk)]"><Btn data-nav :variant="c.status === 'preparing' ? 'primary' : 'secondary'" lg class="!min-h-15 w-full text-xl" @click="advance.mutate({ kot: k, next: c.next })">{{ t(c.label) }}</Btn></div>
              </article>
            </TransitionGroup>
          </section>
        </div>
      </AsyncState>
    </main>
  </div>
</template>
