<script setup lang="ts">
import { useRouter } from 'vue-router';
import { ArrowLeft } from 'lucide-vue-next';
import Btn from '../../shared/ui/Btn.vue';
import PayPanel from './PayPanel.vue';
import { homePath } from '../../shared/lib/profile.ts';
import { t } from '../../shared/i18n/index.ts';
import { useBackKey } from '../../shared/lib/shortcuts.ts';

/** Full-screen payment for restaurants. Shops and garages take the money in the bill itself. */
defineProps<{ id: string }>();
const router = useRouter();
useBackKey(() => router.push(homePath()), 'sc.g.pay');
</script>

<template>
  <main class="mx-auto min-h-dvh max-w-md space-y-4 px-4 pb-8 pt-3 short:space-y-0 short:pt-0">
    <Btn variant="ghost" @click="router.push(homePath())"><ArrowLeft class="size-6" aria-hidden="true" />{{ t('common.back') }}</Btn>
    <PayPanel :id="id" @next="router.replace(homePath())" />
  </main>
</template>
