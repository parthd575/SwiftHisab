<script setup lang="ts">
import { Users as EmptyUsers } from 'lucide-vue-next';
import { ref } from 'vue';
import { Banknote, ClipboardList, ConciergeBell, KeyRound, Plus } from 'lucide-vue-next';
import AsyncState from '../../shared/ui/AsyncState.vue';
import Btn from '../../shared/ui/Btn.vue';
import Switch from '../../shared/ui/Switch.vue';
import StaffSheet from './StaffSheet.vue';
import { useResource } from '../../shared/api/resource.ts';
import type { StaffUser } from '../../shared/api/types.ts';
import { t, type Key } from '../../shared/i18n/index.ts';
import { outletId, session } from '../../shared/lib/session.ts';
import { toast } from '../../shared/lib/toast.ts';
import { roleAtLeast } from '@pos/shared';
import Kbd from '../../shared/ui/Kbd.vue';
import { useShortcuts } from '../../shared/lib/shortcuts.ts';
import { useOpenLink } from '../../shared/lib/openLink.ts';

const staff = useResource<StaffUser>('/users', 'tenant');
const editing = ref<{ u: StaffUser | null } | null>(null);
const me = () => session.me!;
// You can only manage people below your own role, and never deactivate yourself.
const manageable = (u: StaffUser) => u.id !== me().id && (me().role === 'owner' || !roleAtLeast(u.role, me().role));
const ROLE = { // the same four colours as the badges on the website
  captain: { icon: ConciergeBell, color: '#0E7A55', ink: '#fff' }, cashier: { icon: Banknote, color: '#FFC22E', ink: '#0B2019' },
  manager: { icon: ClipboardList, color: '#C9531F', ink: '#fff' }, owner: { icon: KeyRound, color: '#14503D', ink: '#FFC22E' },
};
useShortcuts([{ keys: 'n', label: 'sc.newRecord', group: 'sc.g.lists', run: () => { editing.value = { u: null }; } }]);
useOpenLink(() => !!staff.list.data.value, (id) => { const u = staff.items.value.find((x) => x.id === id); if (id === 'new' || (u && manageable(u))) editing.value = { u: u ?? null }; });
const save = (body: Record<string, unknown>) => staff.save.mutate({ id: editing.value?.u?.id, body }, { onSuccess: () => { toast(t('mg.saved')); editing.value = null; } });
</script>

<template>
  <main class="page space-y-4">
    <Btn variant="primary" class="w-full sm:w-auto" @click="editing = { u: null }"><Plus class="size-5" aria-hidden="true" />{{ t('mg.addStaff') }}<Kbd keys="n" /></Btn>
    <AsyncState :icon="EmptyUsers" :q="staff.list" :is-empty="(d) => d.length === 0" :empty="t('mg.staffEmpty')">
      <!-- Badges on their straps, coloured by role. -->
      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] sm:gap-4">
        <li v-for="u in staff.items.value" :key="u.id" class="badge card flex flex-col" :style="{ '--strap': ROLE[u.role].color }">
          <component :is="manageable(u) ? 'button' : 'div'" :type="manageable(u) ? 'button' : undefined" class="flex flex-1 flex-col items-center rounded-card px-3 pb-3 pt-8 text-center" :class="u.active ? '' : 'opacity-55'" @click="manageable(u) && (editing = { u })">
            <span class="grid size-14 place-items-center rounded-full shadow-[inset_0_1px_0_rgb(255_255_255/.35)]" :style="{ background: ROLE[u.role].color, color: ROLE[u.role].ink }" aria-hidden="true"><component :is="ROLE[u.role].icon" class="size-6" /></span>
            <span class="mt-2.5 line-clamp-2 font-display text-lg font-semibold leading-tight [overflow-wrap:anywhere]">{{ u.name }}</span>
            <span class="num mt-0.5 w-full truncate text-sm text-ink-2" :title="u.staffCode ?? u.email ?? undefined">{{ u.staffCode ?? u.email }}</span>
          </component>
          <div class="flex min-h-13 items-center justify-between gap-2 border-t border-line px-3">
            <span class="text-sm font-semibold">{{ t(`mg.role.${u.role}` as Key) }}<span v-if="u.id === me().id" class="font-normal text-ink-2"> ({{ t('mg.you') }})</span></span>
            <Switch v-if="manageable(u)" :model-value="u.active" :label="`${t('mg.active')}: ${u.name}`" @update:model-value="(v) => staff.save.mutate({ id: u.id, body: { active: v } })" />
          </div>
        </li>
      </ul>
    </AsyncState>
    <StaffSheet :open="!!editing" :user="editing?.u ?? null" :actor-role="me().role" :outlets="me().outlets" :current-outlet="outletId()" :busy="staff.save.isPending.value" @close="editing = null" @save="save" />
  </main>
</template>
