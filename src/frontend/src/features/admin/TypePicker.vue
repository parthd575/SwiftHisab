<script setup lang="ts">
import { BUSINESS_TYPES, type BusinessType } from '@pos/shared';
import RadioCard from '../../shared/ui/RadioCard.vue';
import { TYPE_META } from '../../shared/lib/profile.ts';
import { t } from '../../shared/i18n/index.ts';

/** The three business types as radio cards. Admin picks one per client; it decides which screens load after sign-in. */
defineProps<{ modelValue: BusinessType; disabled?: boolean }>();
defineEmits<{ 'update:modelValue': [v: BusinessType] }>();
</script>

<template>
  <div class="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Business type">
    <RadioCard v-for="b in BUSINESS_TYPES" :key="b" :selected="b === modelValue" :class="disabled ? 'pointer-events-none opacity-60' : ''" @click="$emit('update:modelValue', b)">
      <component :is="TYPE_META[b].icon" class="size-6" aria-hidden="true" />{{ t(TYPE_META[b].label) }}
    </RadioCard>
  </div>
</template>
