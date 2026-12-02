<script setup lang="ts">
import { reactive, ref } from 'vue';
import { Copy, MessageCircle } from 'lucide-vue-next';
import { contact } from '../config.ts';
import { messageFor, whatsappLink, type DemoRequest } from '../lib/message.ts';

const form = reactive<DemoRequest>({ name: '', business: '', trade: 'Café or restaurant', city: '', note: '' });
const errors = reactive({ name: '', business: '', city: '' });
const draft = ref('');
const copied = ref('');
const required = [['name', 'Your name', 'name'], ['business', 'Business name', 'organization'], ['city', 'City', 'address-level2']] as const;

function submit() {
  for (const [key, label] of required) errors[key] = form[key].trim() ? '' : `Enter ${label.toLowerCase()}.`;
  const first = required.find(([k]) => errors[k]);
  if (first) { document.getElementById(`f-${first[0]}`)?.focus(); return; }
  draft.value = messageFor(form);
  copied.value = '';
  window.open(whatsappLink(contact.whatsapp, draft.value), '_blank', 'noopener');
}
async function copy() {
  try { await navigator.clipboard.writeText(draft.value); copied.value = 'Copied.'; } catch { copied.value = 'Select the text and copy it.'; }
}
const field = 'min-h-12 w-full rounded-[10px] border border-[#76877F] bg-white px-3.5 text-base aria-[invalid=true]:border-void';
</script>

<template>
  <section id="demo" class="section on-dark ledger text-on-carbon" aria-labelledby="demo-title">
    <div class="wrap grid items-start gap-12 lg:grid-cols-2 lg:gap-20">
      <div>
        <h2 id="demo-title">See it run on your own menu or shelf</h2>
        <p class="lede mt-5">Tell us what you run. The button opens WhatsApp with your message already written, and nothing is sent until you press send there.</p>
        <p class="mt-8 text-on-carbon-2">In a demo we set up your type of business, add a few of your items and bill them with you.</p>
      </div>
      <form class="on-light rounded-2xl bg-paper p-6 text-ink sm:p-8" novalidate @submit.prevent="submit">
        <div class="grid gap-4 sm:grid-cols-2">
          <div v-for="[key, label, auto] in required" :key="key" :class="key === 'city' ? 'sm:col-span-2' : ''">
            <label :for="`f-${key}`" class="mb-1.5 block font-semibold">{{ label }}</label>
            <input :id="`f-${key}`" v-model="form[key]" :name="key" :autocomplete="auto" :class="field" :aria-invalid="!!errors[key]" :aria-describedby="errors[key] ? `e-${key}` : undefined" required @input="errors[key] = ''" />
            <p v-if="errors[key]" :id="`e-${key}`" class="mt-1 text-[.9375rem] text-void" role="alert">{{ errors[key] }}</p>
          </div>
          <div class="sm:col-span-2"><label for="f-trade" class="mb-1.5 block font-semibold">What you run</label><select id="f-trade" v-model="form.trade" :class="field"><option>Café or restaurant</option><option>Kirana store</option><option>Garage</option></select></div>
          <div class="sm:col-span-2"><label for="f-note" class="mb-1.5 block font-semibold">Anything we should know <span class="font-normal text-ink-2">(optional)</span></label><textarea id="f-note" v-model="form.note" rows="3" :class="[field, 'py-3']" /></div>
        </div>
        <button type="submit" class="btn mt-5 w-full bg-paid text-white hover:bg-[#085C40]"><MessageCircle :size="18" aria-hidden="true" />Send on WhatsApp</button>
        <div v-if="draft" class="mt-5 rounded-xl border border-line bg-white p-4" aria-live="polite">
          <p class="font-semibold">WhatsApp did not open? Copy your message instead.</p>
          <pre class="mt-2 whitespace-pre-wrap font-sans text-[.9375rem] text-ink-2">{{ draft }}</pre>
          <button type="button" class="btn btn-ink mt-3" @click="copy"><Copy :size="16" aria-hidden="true" />Copy message</button><span class="ml-3 text-paid" role="status">{{ copied }}</span>
        </div>
      </form>
    </div>
  </section>
</template>
