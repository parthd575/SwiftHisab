<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { AnimatePresence, m } from 'motion-v';
import { Delete, RotateCcw, X } from 'lucide-vue-next';
import { billFor, formatMoney } from '../lib/bill.ts';
import { append, firstBroken, type Entry } from '../lib/chain.ts';
import { easeOut } from '../lib/motion.ts';

const start = { paneer: 1, khichdi: 1, coffee: 2 };
const lines = billFor(start).lines;
const voided = ref<string[]>([]);
const total = computed(() => billFor(Object.fromEntries(Object.entries(start).filter(([id]) => !voided.value.includes(id)))).totalPaise);

/* PIN pad */
const pad = ref<HTMLElement | null>(null);
const asking = ref<string | null>(null);
const pin = ref('');
const wrong = ref(false);
const last = ref('');
const name = (id: string | null) => lines.find((l) => l.id === id)?.name ?? '';
let timer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(timer));

function ask(id: string) { clearTimeout(timer); asking.value = id; pin.value = ''; wrong.value = false; pad.value?.focus(); }
function cancel() { asking.value = null; pin.value = ''; wrong.value = false; }
function press(key: string) {
  if (!asking.value || pin.value.length === 4) return;
  wrong.value = false;
  pin.value += key;
  if (pin.value.length === 4) timer = setTimeout(check, 220); // long enough to see the fourth dot
}
async function check() {
  if (pin.value !== '2222') { wrong.value = true; pin.value = ''; return; }
  const line = lines.find((l) => l.id === asking.value)!;
  voided.value = [...voided.value, line.id];
  last.value = line.name;
  cancel();
  if (original.value.length) restore();
  chain.value = await append(chain.value, `10:${50 + chain.value.length} M1 voided ${line.name} ${formatMoney(line.grossPaise)}`);
  broken.value = await firstBroken(chain.value);
}
function onKey(e: KeyboardEvent) {
  if (/^\d$/.test(e.key)) press(e.key);
  else if (e.key === 'Backspace') pin.value = pin.value.slice(0, -1);
  else if (e.key === 'Escape') cancel();
}

/* Account book: each entry's SHA-256 covers the one before it, as in the product. */
const seed = ['10:42 C1 opened table 7', '10:44 C1 sent KOT 42 to the kitchen'];
const chain = ref<Entry[]>(seed.map((text) => ({ text, hash: '' })));
const original = ref<Entry[]>([]);
const broken = ref(-1);
const ready = ref(false);
async function build() {
  let c: Entry[] = [];
  for (const t of seed) c = await append(c, t);
  chain.value = c; broken.value = -1; original.value = [];
}
onMounted(async () => { if (!crypto.subtle) return; await build(); ready.value = true; });
async function tamper() {
  original.value = chain.value;
  chain.value = chain.value.map((e, i) => (i === 1 ? { ...e, text: '10:44 No ticket was sent' } : e));
  broken.value = await firstBroken(chain.value);
}
function restore() { chain.value = original.value; original.value = []; broken.value = -1; }
async function reset() { voided.value = []; last.value = ''; cancel(); await build(); }
</script>

<template>
  <section id="guard" class="lamp section on-dark text-on-pine" aria-labelledby="guard-title">
    <div class="wrap">
      <div class="text-center">
        <h2 id="guard-title">Every void and discount <em>has a name on it</em></h2>
        <p class="lede mx-auto mt-5 !max-w-[38rem]">Tap a dish to void it, then enter the manager’s PIN. After that, try to change what the book says.</p>
      </div>

      <div class="on-light mt-12 grid items-end gap-8 md:grid-cols-2 lg:grid-cols-[18rem_16.5rem_1fr] lg:gap-7">
        <!-- the bill -->
        <div class="slip roll torn order-1 self-center px-5 pt-5 !text-[.875rem] shadow-float lg:-rotate-2">
          <p class="flex justify-between text-base font-bold"><span>TABLE 7</span><span>KOT 42</span></p>
          <p class="my-2 border-t border-dashed border-neutral-500" />
          <ul>
            <li v-for="l in lines" :key="l.id">
              <button type="button" class="void-line" :class="{ gone: voided.includes(l.id), asked: asking === l.id }" :disabled="!ready || voided.includes(l.id)" :aria-label="voided.includes(l.id) ? `${l.name}, voided` : `Void ${l.name}`" @click="ask(l.id)">
                <span class="struck flex-1">{{ l.qty }} {{ l.name }}</span><span>{{ voided.includes(l.id) ? 'M1' : formatMoney(l.grossPaise) }}</span><X v-if="!voided.includes(l.id)" :size="15" class="text-void" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <p class="mt-2 flex justify-between border-t border-neutral-900 pt-2 text-lg font-bold" aria-live="polite"><span>TOTAL</span><span>{{ formatMoney(total) }}</span></p>
          <button type="button" class="mt-2 flex min-h-11 w-full items-center justify-center gap-2 font-sans font-semibold text-ink-2" @click="reset"><RotateCcw :size="14" aria-hidden="true" />Start again</button>
        </div>

        <!-- the manager's PIN pad -->
        <div ref="pad" class="pinpad order-2 mx-auto w-full max-w-[17rem]" role="group" tabindex="-1" aria-label="Manager PIN pad. Type the PIN or use the keys." @keydown="onKey">
          <div class="lcd" :class="{ shake: wrong, lit: asking }" role="status">
            <template v-if="asking"><p>{{ wrong ? 'Wrong PIN. Try 2222' : `Void ${name(asking)}` }}</p><p class="mt-2 flex justify-center gap-3" :aria-label="`${pin.length} of 4 digits`"><span v-for="n in 4" :key="n" class="size-3 rounded-full border-2 border-current" :class="pin.length >= n ? 'bg-current' : ''" /></p></template>
            <template v-else><p>{{ last ? `${last} voided` : 'Waiting for a void' }}</p><p class="mt-1 opacity-75">{{ last ? 'Approved by M1' : 'Demo PIN 2222' }}</p></template>
          </div>
          <div class="mt-3 grid grid-cols-3 gap-2">
            <button v-for="k in ['1', '2', '3', '4', '5', '6', '7', '8', '9']" :key="k" type="button" class="key" :disabled="!asking" @click="press(k)">{{ k }}</button>
            <button type="button" class="key !text-[#FF9C8F]" :disabled="!asking" aria-label="Cancel" @click="cancel"><X :size="19" aria-hidden="true" /></button>
            <button type="button" class="key" :disabled="!asking" @click="press('0')">0</button>
            <button type="button" class="key !text-gold" :disabled="!asking" aria-label="Delete last digit" @click="pin = pin.slice(0, -1)"><Delete :size="19" aria-hidden="true" /></button>
          </div>
        </div>

        <!-- the account book -->
        <div class="order-3 min-w-0 md:col-span-2 lg:col-span-1">
          <div class="book">
            <div class="flex items-center justify-between pl-[4.25rem] pr-6"><h3>Audit log</h3>
              <p :key="broken" class="stamp" :class="broken < 0 ? 'text-[#0B6B47]' : 'text-void'" role="status">{{ broken < 0 ? 'Chain verified' : `Edited at line ${broken + 1}` }}</p>
            </div>
            <ol class="min-h-[21.25rem]">
              <AnimatePresence :initial="false">
                <m.li v-for="(e, i) in chain" :key="i" class="book-line" :class="{ bad: broken >= 0 && i >= broken }" :initial="{ opacity: 0, x: -14 }" :animate="{ opacity: 1, x: 0 }" :transition="{ duration: 0.35, ease: easeOut }">
                  <span v-if="i" class="chain-link" :class="{ snapped: broken === i }" aria-hidden="true" /><span class="chain-ring" aria-hidden="true" />
                  <span class="block truncate text-[.9375rem] font-semibold sm:text-base">{{ e.text }}</span>
                  <span class="block truncate font-mono text-xs opacity-75">SHA-256 {{ e.hash || 'computing' }}</span>
                </m.li>
              </AnimatePresence>
            </ol>
          </div>
        </div>
      </div>
      <div class="mt-8 flex flex-col items-center justify-between gap-4 lg:flex-row">
        <p class="max-w-[42rem] text-[.9375rem] text-on-pine-2">The hashes are worked out in your browser. In SwiftHisab the log can only be added to, and the owner can check the whole chain.</p>
        <button v-if="!original.length" type="button" class="btn btn-gold" :disabled="!ready" @click="tamper">Secretly edit line 2</button>
        <button v-else type="button" class="btn btn-gold" @click="restore">Restore line 2</button>
      </div>
    </div>
  </section>
</template>
