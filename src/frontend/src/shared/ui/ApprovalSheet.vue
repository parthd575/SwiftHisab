<script setup lang="ts">
import { ref } from 'vue';
import Sheet from './Sheet.vue';
import PinPad from './PinPad.vue';
import { approvalState } from '../lib/approval.ts';
import { t } from '../i18n/index.ts';
import { session } from '../lib/session.ts';
import { watch } from 'vue';

const code = ref(localStorage.getItem('pos.mgrCode') ?? '');
// Confirming your own action: your staff code is already known.
watch(() => approvalState.open, (o) => { if (o && approvalState.self && session.me?.staffCode) code.value = session.me.staffCode; });
function finish(v: { staffCode: string; pin: string } | null) {
  if (v) try { localStorage.setItem('pos.mgrCode', v.staffCode); } catch { /* ignore */ }
  approvalState.resolve?.(v); approvalState.resolve = undefined; approvalState.open = false;
}
</script>

<template>
  <Sheet :open="approvalState.open" :title="t('approve.title')" @close="finish(null)">
    <p class="mb-3 text-ink-2">{{ approvalState.self ? t('approve.self') : t('approve.hint') }}</p>
    <label class="label" for="mgr">{{ t('approve.code') }}<span class="text-danger" aria-hidden="true"> *</span></label>
    <input id="mgr" v-model="code" class="field mb-5" autocapitalize="characters" autocomplete="off" />
    <PinPad @complete="(pin) => code.trim() && finish({ staffCode: code.trim(), pin })" />
  </Sheet>
</template>
