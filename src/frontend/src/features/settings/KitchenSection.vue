<script setup lang="ts">
import { reactive, watch } from 'vue';
import FormCard from '../../shared/ui/FormCard.vue';
import Field from '../../shared/ui/Field.vue';
import Switch from '../../shared/ui/Switch.vue';
import FloorsAndTables from '../manage/FloorsAndTables.vue';
import StationsCard from './StationsCard.vue';
import { useOutletPatch } from './useOutletPatch.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { t } from '../../shared/i18n/index.ts';

const { settings } = useOutletRecord();
const save = useOutletPatch();
const f = reactive({ warnMin: 10, lateMin: 20, slowTableMin: 45, askGuests: true });
watch(settings, (s) => Object.assign(f, s.kitchen), { immediate: true });
const num = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));
function submit() {
  const warn = num(f.warnMin, 1, 120), late = Math.max(warn + 1, num(f.lateMin, 1, 240)); // red must come after amber
  save.mutate({ settings: { kitchen: { warnMin: warn, lateMin: late, slowTableMin: num(f.slowTableMin, 5, 300), askGuests: f.askGuests } } });
}
</script>

<template>
  <div class="space-y-6">
    <FormCard :title="t('set.kitchen')" :hint="t('set.kitchenHint')" :busy="save.isPending.value" @submit="submit">
      <div class="grid gap-4 sm:grid-cols-3">
        <Field :label="t('set.warnMin')" v-slot="{ id }"><input :id="id" v-model.number="f.warnMin" type="number" min="1" max="120" class="field num" /></Field>
        <Field :label="t('set.lateMin')" v-slot="{ id }"><input :id="id" v-model.number="f.lateMin" type="number" min="2" max="240" class="field num" /></Field>
        <Field :label="t('set.slowMin')" v-slot="{ id }"><input :id="id" v-model.number="f.slowTableMin" type="number" min="5" max="300" class="field num" /></Field>
      </div>
      <Switch v-model="f.askGuests">{{ t('set.askGuests') }}</Switch>
    </FormCard>
    <div class="card p-4 lg:p-6"><FloorsAndTables /></div>
    <StationsCard />
  </div>
</template>
