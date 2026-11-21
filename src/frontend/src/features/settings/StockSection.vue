<script setup lang="ts">
import { computed } from 'vue';
import FormCard from '../../shared/ui/FormCard.vue';
import Switch from '../../shared/ui/Switch.vue';
import { useOutletPatch } from './useOutletPatch.ts';
import { useOutletRecord } from '../../shared/lib/settings.ts';
import { t } from '../../shared/i18n/index.ts';
import { role } from '../../shared/lib/session.ts';

/** Kirana stock rule. Stock is always tracked; this decides whether the shelf count can be sold past zero. */
const { outlet } = useOutletRecord();
const save = useOutletPatch();
const isOwner = computed(() => role() === 'owner');
</script>

<template>
  <FormCard :title="t('set.stock')" :hint="t('set.stockHint')" no-save>
    <p v-if="!isOwner" class="rounded-ctl bg-info-soft p-3 text-info">{{ t('mg.ownerOnly') }}</p>
    <fieldset :disabled="!isOwner || save.isPending.value" class="disabled:opacity-60">
      <Switch :model-value="outlet?.allowNegativeStock ?? false" @update:model-value="(v: boolean) => save.mutate({ allowNegativeStock: v })">{{ t('set.negStock') }}</Switch>
      <p class="mt-1 text-sm text-ink-2">{{ t('set.negStockHint') }}</p>
    </fieldset>
  </FormCard>
</template>
