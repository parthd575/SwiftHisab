<script setup lang="ts">
import { ref } from 'vue';
import { Plus } from 'lucide-vue-next';
import Btn from '../../shared/ui/Btn.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import AsyncState from '../../shared/ui/AsyncState.vue';
import NameSheet from '../manage/NameSheet.vue';
import { useResource } from '../../shared/api/resource.ts';
import type { Station } from '../../shared/api/types.ts';
import { t } from '../../shared/i18n/index.ts';
import { toast } from '../../shared/lib/toast.ts';

const stations = useResource<Station>('/stations');
const editing = ref<{ s: Station | null } | null>(null);
const ok = { onSuccess: () => { toast(t('mg.saved')); editing.value = null; } };
</script>

<template>
  <section class="card space-y-3 p-4 lg:p-6">
    <header><h2 class="text-lg font-semibold">{{ t('mg.stations') }}</h2><p class="text-sm text-ink-2">{{ t('mg.stationsHint') }}</p></header>
    <AsyncState :q="stations.list"><ul class="space-y-2"><ListRow v-for="s in stations.items.value" :key="s.id" @open="editing = { s }"><span class="font-medium">{{ s.name }}</span></ListRow></ul></AsyncState>
    <Btn class="w-full sm:w-auto" @click="editing = { s: null }"><Plus class="size-5" aria-hidden="true" />{{ t('mg.addStation') }}</Btn>
    <NameSheet :open="!!editing" :title="editing?.s ? t('mg.editStation') : t('mg.addStation')" :name="editing?.s?.name ?? ''" :removable="!!editing?.s" :busy="stations.save.isPending.value"
      @close="editing = null" @save="(v) => stations.save.mutate({ id: editing?.s?.id, body: { name: v.name } }, ok)" @remove="editing?.s && stations.remove.mutate(editing.s.id, ok)" />
  </section>
</template>
