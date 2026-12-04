<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { Copy, MessageCircle, SendHorizontal } from 'lucide-vue-next';
import { contact } from '../config.ts';
import { messageFor, whatsappLink, type DemoRequest } from '../lib/message.ts';

const form = reactive<DemoRequest>({ name: '', business: '', trade: 'Café or restaurant', city: '', note: '' });
const errors = reactive({ name: '', business: '', city: '' });
const draft = ref('');
const copied = ref('');
const trades = [['Café or restaurant', 'café or restaurant'], ['Kirana store', 'kirana store'], ['Garage', 'garage']] as const;
const fields = { name: ['Your name', 'name'], business: ['Business name', 'organization'], city: ['City', 'address-level2'] } as const;
type Field = keyof typeof fields;
const keys = Object.keys(fields) as Field[];

// The preview is the message itself, with the blanks still showing.
const preview = computed(() => messageFor({ ...form, name: form.name || '…', business: form.business || '…', city: form.city || '…' }));
// An input is as wide as what is typed in it, so the sentence keeps reading like one.
const width = (k: Field) => ({ width: `${Math.max(form[k].length, fields[k][0].length) + 2.5}ch` });

function submit() {
  for (const k of keys) errors[k] = form[k].trim() ? '' : `Enter ${fields[k][0].toLowerCase()}.`;
  const first = keys.find((k) => errors[k]);
  if (first) { document.getElementById(`f-${first}`)?.focus(); return; }
  draft.value = messageFor(form);
  copied.value = '';
  window.open(whatsappLink(contact.whatsapp, draft.value), '_blank', 'noopener');
}
async function copy() {
  try { await navigator.clipboard.writeText(draft.value); copied.value = 'Copied.'; } catch { copied.value = 'Select the text and copy it.'; }
}
</script>

<template>
  <section id="demo" class="evening section" aria-labelledby="demo-title">
    <div class="sunset" aria-hidden="true" />
    <div class="wrap grid items-center gap-14 lg:grid-cols-[1.25fr_.75fr] lg:gap-14">
      <form class="glass -mx-2 rounded-[32px] px-5 py-8 sm:mx-0 sm:p-10" novalidate @submit.prevent="submit">
        <h2 id="demo-title">Book a demo with your own items</h2>
        <div class="mt-9 font-display text-[clamp(1.5rem,1.1rem+1.5vw,2.25rem)] font-medium leading-[1.75] tracking-[-.02em]">
          Hello, I’m
          <input id="f-name" v-model="form.name" class="blank" :style="width('name')" name="name" :aria-label="fields.name[0]" :placeholder="fields.name[0]" :autocomplete="fields.name[1]" :aria-invalid="!!errors.name" aria-describedby="demo-errors" required @input="errors.name = ''" />
          and I run a
          <select id="f-trade" v-model="form.trade" class="blank" name="trade" aria-label="What you run"><option v-for="[value, label] in trades" :key="value" :value="value">{{ label }}</option></select>
          called
          <input id="f-business" v-model="form.business" class="blank" :style="width('business')" name="business" :aria-label="fields.business[0]" :placeholder="fields.business[0]" :autocomplete="fields.business[1]" :aria-invalid="!!errors.business" aria-describedby="demo-errors" required @input="errors.business = ''" />
          in
          <input id="f-city" v-model="form.city" class="blank" :style="width('city')" name="city" :aria-label="fields.city[0]" :placeholder="fields.city[0]" :autocomplete="fields.city[1]" :aria-invalid="!!errors.city" aria-describedby="demo-errors" required @input="errors.city = ''" />
        </div>
        <label for="f-note" class="mt-6 block font-semibold">Anything we should know? <span class="font-normal">(optional)</span></label>
        <textarea id="f-note" v-model="form.note" rows="2" class="blank mt-2 !block w-full max-w-[36rem] !py-3 !font-sans !text-base" />
        <p id="demo-errors" class="mt-3 min-h-6 font-semibold text-[#8F1D12]" role="alert">{{ keys.map((k) => errors[k]).filter(Boolean).join(' ') }}</p>
        <div class="mt-2 flex flex-col gap-4 sm:flex-row sm:items-center">
          <button type="submit" class="btn btn-leaf !min-h-14 !px-7 text-lg"><MessageCircle :size="20" aria-hidden="true" />Send on WhatsApp</button>
          <p class="max-w-[20rem] text-[.9375rem]">WhatsApp opens with the message typed in. Nothing goes out until you press send there.</p>
        </div>
        <div v-if="draft" class="mt-6 flex max-w-[36rem] flex-wrap items-center gap-3 rounded-[20px] bg-white/80 p-4" aria-live="polite">
          <p class="flex-1 font-semibold">WhatsApp did not open?</p>
          <button type="button" class="btn btn-ink !min-h-11" @click="copy"><Copy :size="16" aria-hidden="true" />Copy message</button><span role="status">{{ copied }}</span>
        </div>
      </form>

      <!-- What will be in the message box when WhatsApp opens. -->
      <div class="handset relative mx-auto hidden w-full max-w-[20rem] sm:block" aria-hidden="true">
        <div class="flex aspect-[9/15] flex-col bg-[#EEF3EA]">
          <div class="flex items-center gap-3 bg-pine px-4 pb-3 pt-5 text-on-pine">
            <svg width="38" height="38" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#FFC22E" /><path d="M20 16h24v33l-4-3.5-4 3.5-4-3.5-4 3.5-4-3.5-4 3.5z" fill="#0B3327" /><path d="M26 25h12M26 32h12" stroke="#FFC22E" stroke-width="3.5" stroke-linecap="round" /></svg>
            <strong class="text-lg">SwiftHisab</strong>
          </div>
          <div class="chat-ground flex-1" />
          <div class="flex items-end gap-2 p-3">
            <p class="min-w-0 flex-1 whitespace-pre-wrap break-words rounded-[20px] bg-white px-4 py-3 text-base leading-relaxed shadow-soft">{{ preview }}<span class="caret" /></p>
            <span class="grid size-11 shrink-0 place-items-center rounded-full bg-paid text-white"><SendHorizontal :size="19" /></span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
