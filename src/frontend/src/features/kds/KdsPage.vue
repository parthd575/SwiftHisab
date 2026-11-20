<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Printer, Volume2 } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import VegMark from '../../shared/ui/VegMark.vue';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Kot, KotStatus } from '../../shared/api/types.ts';
import { minutesSince, useNow } from '../../shared/lib/clock.ts';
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

const COLUMNS: { status: KotStatus; label: 'kds.start' | 'kds.ready' | 'kds.served'; title: string; next: KotStatus }[] = [
  { status: 'pending', label: 'kds.start', title: 'New', next: 'preparing' },
  { status: 'preparing', label: 'kds.ready', title: 'Preparing', next: 'ready' },
  { status: 'ready', label: 'kds.served', title: 'Ready', next: 'served' },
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

// Age drives urgency: colour + wording, so it still reads in a glare.
const urgency = (k: Kot) => { const m = minutesSince(k.createdAt, now.value), { warnMin, lateMin } = settings.value.kitchen; return { m, late: m >= lateMin, cls: m >= lateMin ? 'border-danger bg-danger-soft' : m >= warnMin ? 'border-accent bg-accent-soft' : 'border-line bg-surface' }; };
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
    <header class="flex items-center gap-2 border-b border-line bg-surface px-2 py-1.5">
      <Btn variant="ghost" :aria-label="t('common.back')" @click="router.push('/floor')"><ArrowLeft class="size-6" aria-hidden="true" /></Btn>
      <div class="flex min-w-0 flex-1 gap-2 overflow-x-auto" role="tablist">
        <Btn role="tab" :aria-selected="!station" :variant="!station ? 'primary' : 'secondary'" @click="station = ''">{{ t('kds.all') }}</Btn>
        <Btn v-for="s in stations.data.value ?? []" :key="s.id" role="tab" :aria-selected="station === s.id" :variant="station === s.id ? 'primary' : 'secondary'" class="shrink-0" @click="station = s.id">{{ s.name }}</Btn>
      </div>
      <Btn :variant="sound ? 'primary' : 'secondary'" :aria-pressed="sound" :aria-label="t('kds.sound')" @click="sound = !sound; beep()"><Volume2 class="size-5" aria-hidden="true" /></Btn>
    </header>

    <main v-roving="'[data-nav]'" class="flex-1 p-3">
      <AsyncState :q="kots" :is-empty="(d) => d.length === 0" :empty="t('kds.empty')">
        <div class="grid items-start gap-3 md:grid-cols-3">
          <section v-for="c in COLUMNS" :key="c.status" :aria-label="c.title">
            <h2 class="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-ink-2">{{ c.title }}<Chip tone="neutral" class="num">{{ by(c.status).length }}</Chip></h2>
            <div class="space-y-3">
              <article v-for="k in by(c.status)" :key="k.id" class="pop rounded-card border-2 p-3" :class="urgency(k).cls">
                <header class="mb-2 flex items-baseline justify-between">
                  <h3 class="text-2xl font-bold"><span class="num">#{{ k.kotNumber }}</span> · {{ k.tableName ?? k.channel }}</h3>
                  <button type="button" class="btn btn-ghost !min-h-10 !px-2" :aria-label="t('print.kot')" @click="printKots([k], k.tableName)"><Printer class="size-5" aria-hidden="true" /></button>
                  <span class="num text-lg font-semibold" :class="urgency(k).late ? 'text-danger' : ''">{{ t('kds.min', { n: urgency(k).m }) }}</span>
                </header>
                <ul class="space-y-2">
                  <li v-for="i in k.items" :key="i.id" class="flex items-start gap-2 text-xl">
                    <VegMark :type="i.vegType" class="mt-1.5" />
                    <div><p class="font-semibold"><span class="num">{{ i.qty }}×</span> {{ i.name }}</p>
                      <div class="flex flex-wrap gap-1"><Chip v-for="m in i.modifiers" :key="m.id" :tone="isJain(m) ? 'ok' : 'neutral'" class="!text-base !font-bold">{{ m.name }}</Chip></div>
                      <p v-if="i.note" class="mt-1 rounded bg-accent-soft px-2 text-lg text-accent-strong">{{ i.note }}</p></div>
                  </li>
                </ul>
                <Btn data-nav variant="primary" lg class="mt-3 w-full" @click="advance.mutate({ kot: k, next: c.next })">{{ t(c.label) }}</Btn>
              </article>
            </div>
          </section>
        </div>
      </AsyncState>
    </main>
  </div>
</template>
