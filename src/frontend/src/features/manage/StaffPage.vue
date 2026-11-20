<script setup lang="ts">
import { Users as EmptyUsers } from 'lucide-vue-next';
import { ref } from 'vue';
import { Plus } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Chip from '../../shared/ui/Chip.vue';
import ListRow from '../../shared/ui/ListRow.vue';
import Switch from '../../shared/ui/Switch.vue';
import StaffSheet from './StaffSheet.vue';
import { useResource } from '../../shared/api/resource.ts';
import type { StaffUser } from '../../shared/api/types.ts';
import { t, type Key } from '../../shared/i18n/index.ts';
import { outletId, session } from '../../shared/lib/session.ts';
import { toast } from '../../shared/lib/toast.ts';
import { roleAtLeast } from '@pos/shared';
import Kbd from '../../shared/ui/Kbd.vue';
import { usePaletteSource, useShortcuts } from '../../shared/lib/shortcuts.ts';

const staff = useResource<StaffUser>('/users', 'tenant');
const editing = ref<{ u: StaffUser | null } | null>(null);
const me = () => session.me!;
// You can only manage people below your own role, and never deactivate yourself.
const manageable = (u: StaffUser) => u.id !== me().id && (me().role === 'owner' || !roleAtLeast(u.role, me().role));
const tone = (r: string) => (r === 'owner' ? 'accent' : r === 'manager' ? 'info' : 'neutral');
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => { editing.value = { u: null }; } }]);
usePaletteSource(() => staff.items.value.filter(manageable).map((u) => ({ id: `staff:${u.id}`, label: u.name, group: 'cp.staff' as const, hint: t('cp.edit'), keywords: `${u.staffCode ?? ''} ${u.email ?? ''}`, run: () => { editing.value = { u }; } })));
const save = (body: Record<string, unknown>) => staff.save.mutate({ id: editing.value?.u?.id, body }, { onSuccess: () => { toast(t('mg.saved')); editing.value = null; } });
</script>

<template>
  <main class="page space-y-4">
    <Btn variant="primary" class="w-full" @click="editing = { u: null }"><Plus class="size-5" aria-hidden="true" />{{ t('mg.addStaff') }}<Kbd keys="n" /></Btn>
    <AsyncState :icon="EmptyUsers" :q="staff.list" :is-empty="(d) => d.length === 0" :empty="t('mg.staffEmpty')">
      <ul class="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        <ListRow v-for="u in staff.items.value" :key="u.id" :class="u.active ? '' : 'opacity-60'" @open="manageable(u) && (editing = { u })">
          <span class="min-w-0 flex-1"><span class="block font-medium">{{ u.name }}<span v-if="u.id === me().id" class="ml-2 text-sm text-ink-2">({{ t('mg.you') }})</span></span>
            <span class="num text-sm text-ink-2">{{ u.staffCode ?? u.email }}</span></span>
          <Chip :tone="tone(u.role)">{{ t(`mg.role.${u.role}` as Key) }}</Chip>
          <template #end><Switch v-if="manageable(u)" :model-value="u.active" :label="`${t('mg.active')}: ${u.name}`" @update:model-value="(v) => staff.save.mutate({ id: u.id, body: { active: v } })" /></template>
        </ListRow>
      </ul>
    </AsyncState>
    <StaffSheet :open="!!editing" :user="editing?.u ?? null" :actor-role="me().role" :outlets="me().outlets" :current-outlet="outletId()" :busy="staff.save.isPending.value" @close="editing = null" @save="save" />
  </main>
</template>
