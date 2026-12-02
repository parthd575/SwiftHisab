<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { AnimatePresence, m } from 'motion-v';
import { Link2, Link2Off, Lock, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-vue-next';
import { billFor, formatMoney } from '../lib/bill.ts';
import { append, firstBroken, type Entry } from '../lib/chain.ts';
import { easeOut } from '../lib/motion.ts';

const start = { paneer: 1, khichdi: 1, coffee: 2 };
const qty = ref<Record<string, number>>({ ...start });
const bill = computed(() => billFor(qty.value));
const asking = ref<string | null>(null);
const pin = ref('');
const error = ref('');
const seed = ['10:42 Table 7 opened by captain C1', '10:44 KOT 42 sent to the kitchen'];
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

function ask(id: string) {
  asking.value = id; pin.value = ''; error.value = '';
  setTimeout(() => document.getElementById('pin')?.focus(), 30);
}
async function approve() {
  if (pin.value !== '2222') { error.value = 'That PIN is not a manager’s. The demo PIN is 2222.'; return; }
  const line = bill.value.lines.find((l) => l.id === asking.value)!;
  const next = { ...qty.value }; delete next[line.id]; qty.value = next;
  chain.value = await append(chain.value, `10:${51 + chain.value.length} Void ${line.name} ${formatMoney(line.grossPaise)}, approved by M1`);
  broken.value = await firstBroken(chain.value);
  asking.value = null;
}
async function tamper() {
  original.value = chain.value;
  chain.value = chain.value.map((e, i) => (i === 1 ? { ...e, text: '10:44 No KOT was sent' } : e));
  broken.value = await firstBroken(chain.value);
}
async function restore() { chain.value = original.value; original.value = []; broken.value = await firstBroken(chain.value); }
async function reset() { qty.value = { ...start }; asking.value = null; await build(); }
</script>

<template>
  <section id="guard" class="section on-dark ledger text-on-carbon" aria-labelledby="guard-title">
    <div class="wrap">
      <h2 id="guard-title" class="max-w-4xl">Nothing leaves a bill without a name on it</h2>
      <p class="lede mt-5">Voiding a dish the kitchen already has, giving a discount, cancelling an order or issuing a credit note needs a manager’s PIN. Try it: remove a dish, then try to rewrite history.</p>

      <div class="mt-12 grid gap-6 lg:grid-cols-[.85fr_1.15fr]">
        <div class="app on-light flex flex-col self-start">
          <div class="app-bar"><strong>Table 7, sent to kitchen</strong><button type="button" class="link min-h-11 font-semibold text-p-ink-2" @click="reset">Reset demo</button></div>
          <ul class="px-4">
            <li v-for="l in bill.lines" :key="l.id" class="num border-b border-p-line">
              <div class="flex items-center gap-3 py-2">
                <span class="flex-1">{{ l.qty }} × {{ l.name }}</span><span class="font-semibold">{{ formatMoney(l.grossPaise) }}</span>
                <button type="button" class="press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-void hover:bg-red-50 disabled:opacity-50" :disabled="!ready" :aria-label="`Void ${l.name}`" @click="ask(l.id)"><Trash2 :size="15" aria-hidden="true" />Void</button>
              </div>
              <AnimatePresence>
                <m.form v-if="asking === l.id" class="mb-3 rounded-xl border border-p-line bg-p-surface p-3" :initial="{ opacity: 0, scale: 0.96 }" :animate="{ opacity: 1, scale: 1 }" :exit="{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }" :transition="{ duration: 0.2, ease: easeOut }" style="transform-origin: top right" @submit.prevent="approve" @keydown.esc="asking = null">
                  <label for="pin" class="flex items-center gap-2 font-semibold"><Lock :size="15" aria-hidden="true" />Manager PIN <span class="font-normal text-p-ink-2">(demo: 2222)</span></label>
                  <div class="mt-2 flex gap-2">
                    <input id="pin" v-model="pin" inputmode="numeric" maxlength="4" autocomplete="off" class="num min-h-12 w-full min-w-0 rounded-[10px] border border-p-line px-3 text-lg tracking-[.4em]" :aria-invalid="!!error" aria-describedby="pin-error" />
                    <button type="submit" class="btn bg-void text-white">Approve void</button>
                  </div>
                  <p id="pin-error" class="mt-1 text-void" role="alert">{{ error }}</p>
                </m.form>
              </AnimatePresence>
            </li>
            <li v-if="!bill.lines.length" class="py-6 text-center text-p-ink-2">Every dish is voided, and every void is on record.</li>
          </ul>
          <p class="num flex items-baseline justify-between p-4"><strong>Total with GST</strong><span class="font-display text-3xl font-bold">{{ formatMoney(bill.totalPaise) }}</span></p>
        </div>

        <div class="min-w-0 rounded-2xl border border-carbon-line bg-carbon-2 p-4 sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3>Audit log</h3>
            <p class="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[.9375rem] font-semibold text-ink" :class="broken < 0 ? 'bg-mint' : 'bg-pink'" aria-live="polite">
              <component :is="broken < 0 ? ShieldCheck : ShieldAlert" :size="16" aria-hidden="true" />{{ broken < 0 ? 'Chain verified' : `Tampering found at entry ${broken + 1}` }}
            </p>
          </div>
          <ol class="mt-4 space-y-2">
            <AnimatePresence :initial="false">
              <m.li v-for="(e, i) in chain" :key="i" class="rounded-xl border p-3" :class="broken >= 0 && i >= broken ? 'border-pink bg-void/35' : 'border-carbon-line bg-carbon'"
                :initial="{ opacity: 0, y: 12 }" :animate="{ opacity: 1, y: 0 }" :transition="{ duration: 0.3, ease: easeOut }">
                <p class="font-semibold">{{ e.text }}</p>
                <p class="mt-1 flex items-center gap-2 font-mono text-xs text-on-carbon-2"><component :is="broken >= 0 && i >= broken ? Link2Off : Link2" :size="13" aria-hidden="true" /><span class="truncate">SHA-256 {{ e.hash || 'computing' }}</span></p>
              </m.li>
            </AnimatePresence>
          </ol>
          <button v-if="!original.length" type="button" class="btn btn-line mt-4" :disabled="!ready" @click="tamper">Secretly edit entry 2</button>
          <button v-else type="button" class="btn btn-pink mt-4" @click="restore">Restore the original entry</button>
          <p class="mt-4 text-[.9375rem] text-on-carbon-2">These hashes are computed in your browser. In the product the log is append-only in the database, and the owner can verify the whole chain.</p>
        </div>
      </div>
    </div>
  </section>
</template>
