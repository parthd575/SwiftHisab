<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { AnimatePresence, m } from 'motion-v';
import { Check, ChefHat, Minus, Pause, Play, QrCode, Send } from 'lucide-vue-next';
import { billFor, dishes, formatMoney } from '../lib/bill.ts';
import { easeOut, useReduced, useVisible } from '../lib/motion.ts';

interface Ticket { id: number; station: string; lines: string[] }
type Stage = 'adding' | 'sent' | 'paid';

const root = ref<HTMLElement | null>(null);
const visible = useVisible(root);
const reduced = useReduced();

// The still state (server render, reduced motion) is a bill in progress, never an empty screen.
const qty = ref<Record<string, number>>({ paneer: 1, coffee: 2 });
const stage = ref<Stage>('adding');
const tickets = ref<Ticket[]>([{ id: 41, station: 'Kitchen', lines: ['1 × Dal Khichdi'] }]);
const sales = ref(1842600);
const bills = ref(23);
const playing = ref(true);
const announce = ref('');
let ticketNo = 42;

const bill = computed(() => billFor(qty.value));
const empty = computed(() => bill.value.lines.length === 0);

function add(id: string) {
  if (stage.value === 'paid') reset();
  qty.value = { ...qty.value, [id]: (qty.value[id] ?? 0) + 1 };
  stage.value = 'adding';
}
function remove(id: string) {
  const next = { ...qty.value };
  if ((next[id] ?? 0) > 1) next[id]!--; else delete next[id];
  qty.value = next;
  stage.value = 'adding';
}
function send() {
  if (empty.value || stage.value !== 'adding') return;
  const by = new Map<string, string[]>();
  for (const l of bill.value.lines) {
    const station = dishes.find((d) => d.id === l.id)!.station;
    by.set(station, [...(by.get(station) ?? []), `${l.qty} × ${l.name}`]);
  }
  tickets.value = [...[...by].map(([station, lines]) => ({ id: ticketNo++, station, lines })), ...tickets.value].slice(0, 3);
  stage.value = 'sent';
}
function pay() {
  if (stage.value !== 'sent') return;
  sales.value += bill.value.totalPaise;
  bills.value++;
  stage.value = 'paid';
}
function reset() { qty.value = {}; stage.value = 'adding'; }

/* Autoplay: a scripted service played by a drawn mouse pointer, which stops for good as soon as someone touches the demo. */
interface Step { at?: string; run?: () => void } // `at` names the button the pointer travels to and presses
const script: Step[] = [
  { at: 'send', run: send }, {}, { at: 'pay', run: pay }, {}, { at: 'reset', run: reset },
  ...['paneer', 'naan', 'naan', 'chaas'].map((id) => ({ at: `add-${id}`, run: () => add(id) })),
];
const TRAVEL = 750, HOLD = 170;
const pointer = ref({ x: 0, y: 0, shown: false, down: false, clicks: 0 });
let step = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let pressed: Element | undefined;
const later = (ms: number, fn: () => void) => (timer = setTimeout(fn, ms));

function release() { pressed?.classList.remove('tapped'); pressed = undefined; pointer.value.down = false; }
function play() {
  const { at, run } = script[step % script.length]!;
  const target = at ? root.value?.querySelector(`[data-demo="${at}"]`) : null;
  if (!target) { step++; later(at ? 200 : 900, play); return; }
  const box = target.getBoundingClientRect(), frame = root.value!.getBoundingClientRect();
  Object.assign(pointer.value, { x: box.left - frame.left + box.width * 0.62, y: box.top - frame.top + box.height * 0.58, shown: true });
  later(TRAVEL, () => {
    pressed = target;
    target.classList.add('tapped');
    pointer.value.down = true;
    pointer.value.clicks++;
    later(HOLD, () => { release(); run!(); step++; later(420, play); });
  });
}
function stop() { clearTimeout(timer); release(); }

const running = computed(() => playing.value && visible.value && !reduced.value);
watch(running, (on) => {
  stop();
  if (!on) return;
  if (!pointer.value.shown && root.value) Object.assign(pointer.value, { x: root.value.clientWidth * 0.5, y: Math.min(root.value.clientHeight * 0.6, 420) });
  later(500, play);
});
watch([playing, reduced], () => { if (!playing.value || reduced.value) pointer.value.shown = false; });
onBeforeUnmount(stop);

function touch(action: () => void) {
  playing.value = false;
  action();
  announce.value = stage.value === 'paid' ? `Paid. Sales today ${formatMoney(sales.value)}` : stage.value === 'sent' ? 'Sent to the kitchen' : `Bill total ${formatMoney(bill.value.totalPaise)}`;
}
</script>

<template>
  <div ref="root" class="on-light relative rounded-[22px] border border-carbon-line bg-carbon-2 p-2 shadow-[0_40px_80px_-30px_rgb(3_18_13/.75)] sm:p-3">
    <div class="app">
      <div class="app-bar">
        <p class="font-semibold">Demo Café <span class="font-normal text-p-ink-2">· Table 7</span></p>
        <div class="flex items-center gap-3">
          <p class="hidden text-p-ink-2 sm:block">Sales today <strong class="num text-p-ink">{{ formatMoney(sales) }}</strong> from <span class="num">{{ bills }}</span> bills</p>
          <button v-if="!reduced" type="button" class="press inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-p-line bg-p-surface px-3 font-semibold" @click="playing = !playing">
            <component :is="playing ? Pause : Play" :size="14" aria-hidden="true" />{{ playing ? 'Pause demo' : 'Play demo' }}
          </button>
        </div>
      </div>

      <div class="grid gap-3 p-3 md:grid-cols-[1.15fr_1fr] lg:grid-cols-[1.2fr_1fr_.85fr]">
        <div>
          <p class="font-semibold leading-6">Tap a dish</p>
          <ul class="mt-2 grid grid-cols-2 gap-2">
            <li v-for="d in dishes" :key="d.id">
              <button type="button" :data-demo="`add-${d.id}`" class="press app-card flex h-full min-h-[4.75rem] w-full flex-col justify-between p-3 text-left hover:!border-p-accent" :class="qty[d.id] ? '!border-p-accent !bg-p-accent-soft' : ''" @click="touch(() => add(d.id))">
                <span class="font-semibold leading-tight">{{ d.name }}</span>
                <span class="num flex justify-between text-p-ink-2">{{ formatMoney(d.paise) }}<span v-if="qty[d.id]" class="font-bold text-[#854D0E]">× {{ qty[d.id] }}</span></span>
              </button>
            </li>
          </ul>
        </div>

        <div class="app-card flex min-h-[20rem] flex-col p-3">
          <p class="font-semibold leading-6">Bill</p>
          <ul class="mt-1 flex-1">
            <AnimatePresence :initial="false">
              <m.li v-for="l in bill.lines" :key="l.id" class="flex items-center gap-2 border-b border-p-line py-1"
                :initial="{ opacity: 0, x: -10 }" :animate="{ opacity: 1, x: 0 }" :exit="{ opacity: 0, x: 10, transition: { duration: 0.14 } }" :transition="{ duration: 0.22, ease: easeOut }">
                <button type="button" class="press grid size-11 shrink-0 place-items-center rounded-lg text-p-ink-2 hover:bg-p-sunk" :aria-label="`Remove one ${l.name}`" :disabled="stage !== 'adding'" :class="stage !== 'adding' ? 'invisible' : ''" @click="touch(() => remove(l.id))"><Minus :size="14" aria-hidden="true" /></button>
                <span class="min-w-0 flex-1 truncate">{{ l.qty }} × {{ l.name }}</span>
                <span class="num font-semibold">{{ formatMoney(l.grossPaise) }}</span>
              </m.li>
            </AnimatePresence>
            <li v-if="empty" class="py-6 text-center text-p-ink-2">New bill. Tap a dish to add it.</li>
          </ul>
          <dl class="num mt-2 space-y-0.5 text-p-ink-2">
            <div class="flex justify-between"><dt>CGST 2.5%</dt><dd>{{ formatMoney(bill.cgstPaise) }}</dd></div>
            <div class="flex justify-between"><dt>SGST 2.5%</dt><dd>{{ formatMoney(bill.sgstPaise) }}</dd></div>
            <div class="flex items-baseline justify-between text-p-ink"><dt class="text-base font-bold">Total</dt><dd class="font-display text-3xl font-bold">{{ formatMoney(bill.totalPaise) }}</dd></div>
          </dl>
          <button v-if="stage === 'adding'" type="button" data-demo="send" class="btn mt-3 bg-p-accent text-white disabled:opacity-50" :disabled="empty" @click="touch(send)"><Send :size="16" aria-hidden="true" />Send to kitchen</button>
          <button v-else-if="stage === 'sent'" type="button" data-demo="pay" class="btn mt-3 bg-p-info text-white" @click="touch(pay)"><QrCode :size="16" aria-hidden="true" />Record UPI payment</button>
          <button v-else type="button" data-demo="reset" class="btn mt-3 bg-p-ok-soft text-p-ok" @click="touch(reset)"><Check :size="16" aria-hidden="true" />Paid by UPI. Start a new bill</button>
        </div>

        <div class="md:col-span-2 lg:col-span-1">
          <p class="flex items-center gap-2 font-semibold leading-6"><ChefHat :size="16" aria-hidden="true" />Kitchen tickets</p>
          <ul class="mt-2 grid gap-2 md:grid-cols-3 lg:grid-cols-1">
            <AnimatePresence :initial="false">
              <m.li v-for="t in tickets" :key="t.id" layout class="slip torn rounded-t-md border border-b-0 border-p-line p-3"
                :initial="{ opacity: 0, y: -16, scale: 0.96 }" :animate="{ opacity: 1, y: 0, scale: 1 }" :exit="{ opacity: 0, transition: { duration: 0.12 } }" :transition="{ type: 'spring', duration: 0.45, bounce: 0.15 }">
                <p class="flex justify-between font-bold"><span>KOT {{ t.id }}</span><span>{{ t.station }}</span></p>
                <p v-for="line in t.lines" :key="line">{{ line }}</p>
              </m.li>
            </AnimatePresence>
          </ul>
        </div>
      </div>
    </div>
    <div class="demo-pointer" :class="{ on: pointer.shown, down: pointer.down }" :style="{ transform: `translate3d(${pointer.x}px, ${pointer.y}px, 0)` }" aria-hidden="true">
      <span v-if="pointer.clicks" :key="pointer.clicks" class="demo-click" />
      <svg width="30" height="34" viewBox="0 0 26 30"><path d="M3 2.5V23.5L8.4 18.6 12 27 16.6 25 13 16.8H20.6Z" fill="#101C18" stroke="#fff" stroke-width="2" stroke-linejoin="round" /></svg>
    </div>
    <p class="sr-only" aria-live="polite">{{ announce }}</p>
  </div>
</template>
