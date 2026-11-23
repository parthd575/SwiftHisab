<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { UserPlus } from 'lucide-vue-next';
import Sheet from '../../shared/ui/Sheet.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import Field from '../../shared/ui/Field.vue';
import Money from '../../shared/ui/Money.vue';
import { rank } from '../../shared/lib/keys.ts';
import { t } from '../../shared/i18n/index.ts';
import type { Customer } from '../../shared/api/types.ts';
import { useCreateCustomer, useCustomers } from './customers.ts';

/** Pick (or quickly add) a customer: used by the sale, the credit payment and, later, job cards. */
const props = defineProps<{ open: boolean; current?: string | null; createOnly?: boolean }>();
const emit = defineEmits<{ close: []; pick: [c: Customer | null] }>();
const all = useCustomers(), create = useCreateCustomer();
const q = ref(''), adding = ref(false), f = reactive({ name: '', phone: '' }), err = ref('');
watch(() => props.open, (o) => { if (o) { q.value = ''; adding.value = !!props.createOnly; f.name = ''; f.phone = ''; err.value = ''; } });
const shown = computed(() => rank(all.data.value ?? [], q.value, (c) => `${c.name} ${c.phone ?? ''}`).slice(0, 30));
function startAdd() { adding.value = true; if (/^\d/.test(q.value)) f.phone = q.value; else f.name = q.value; }
function save() {
  if (!f.name.trim()) { err.value = t('err.required'); return; }
  if (f.phone && !/^[0-9+]{8,15}$/.test(f.phone)) { err.value = t('cust.badPhone'); return; }
  create.mutate({ name: f.name.trim(), ...(f.phone ? { phone: f.phone } : {}) }, { onSuccess: (c) => emit('pick', c) });
}
</script>

<template>
  <Sheet :open="open" :title="t(createOnly ? 'cust.new' : 'cust.pick')" @close="emit('close')">
    <div v-if="!adding" class="space-y-3">
      <input v-model="q" class="field" type="search" :placeholder="t('cust.search')" :aria-label="t('cust.search')" autocomplete="off" />
      <ul class="max-h-[50dvh] space-y-1 overflow-y-auto">
        <li v-if="current"><Btn class="w-full justify-start" @click="emit('pick', null)">{{ t('cust.walkIn') }}</Btn></li>
        <li v-for="c in shown" :key="c.id">
          <button type="button" class="flex min-h-14 w-full items-center gap-3 rounded-ctl px-3 text-left hover:bg-sunk" :class="c.id === current ? 'bg-accent-soft' : ''" @click="emit('pick', c)">
            <span class="min-w-0 flex-1"><span class="block break-words font-medium">{{ c.name }}</span><span class="num block text-sm text-ink-2">{{ c.phone }}</span></span>
            <Chip v-if="c.balancePaise > 0" tone="danger">{{ t('cust.owes') }} <Money :paise="c.balancePaise" /></Chip>
          </button>
        </li>
        <li v-if="!shown.length" class="p-4 text-center text-ink-2">{{ t('cust.none') }}</li>
      </ul>
      <Btn variant="primary" class="w-full" @click="startAdd"><UserPlus class="size-5" aria-hidden="true" />{{ t('cust.new') }}</Btn>
    </div>
    <form v-else class="space-y-4" novalidate @submit.prevent="save">
      <Field :label="t('common.name')" required v-slot="{ id }"><input :id="id" v-model="f.name" class="field" maxlength="100" autocomplete="off" autofocus /></Field>
      <Field :label="t('cust.phone')" :error="err" v-slot="{ id }"><input :id="id" v-model="f.phone" class="field num" inputmode="tel" maxlength="15" autocomplete="off" /></Field>
      <div class="grid grid-cols-2 gap-2"><Btn @click="createOnly ? emit('close') : (adding = false)">{{ t('common.cancel') }}</Btn><Btn type="submit" variant="primary" :loading="create.isPending.value">{{ t('common.save') }}</Btn></div>
    </form>
  </Sheet>
</template>
