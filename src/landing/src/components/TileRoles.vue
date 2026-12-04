<script setup lang="ts">
import { computed, ref } from 'vue';
import { Banknote, ChartNoAxesColumn, ChefHat, ClipboardList, ConciergeBell, History, KeyRound, LayoutGrid, Lock, Percent, ReceiptIndianRupee, ShieldCheck, Users } from 'lucide-vue-next';

// Mirrors the app: minimum role per route in router.ts, and the two owner-only checks on the server.
const roles = [
  { name: 'Captain', icon: ConciergeBell, color: '#0E7A55', ink: '#fff' }, { name: 'Cashier', icon: Banknote, color: '#FFC22E', ink: '#0B2019' },
  { name: 'Manager', icon: ClipboardList, color: '#C9431F', ink: '#fff' }, { name: 'Admin', icon: KeyRound, color: '#0B3327', ink: '#FFC22E' },
];
const apps = [
  { name: 'Tables', icon: LayoutGrid, min: 0 }, { name: 'Kitchen', icon: ChefHat, min: 0 }, { name: 'Billing', icon: ReceiptIndianRupee, min: 1 }, { name: 'Bill history', icon: History, min: 1 },
  { name: 'Reports', icon: ChartNoAxesColumn, min: 2 }, { name: 'Menu and staff', icon: Users, min: 2 }, { name: 'GST settings', icon: Percent, min: 3 }, { name: 'Audit check', icon: ShieldCheck, min: 3 },
];
const role = ref(0);
const allowed = computed(() => apps.filter((a) => role.value >= a.min).map((a) => a.name).join(', '));
</script>

<template>
  <h3>Everyone sees only their job</h3>
  <p class="mt-2">Staff sign in with a code and PIN. Pull down a badge.</p>
  <div class="rail mt-5" role="group" aria-label="Role">
    <button v-for="(r, i) in roles" :key="r.name" type="button" class="badge" :aria-pressed="role === i" :style="{ '--c': r.color }" @click="role = i">
      <span class="badge-card"><span class="grid size-11 place-items-center rounded-full sm:size-12" :style="{ background: r.color, color: r.ink }"><component :is="r.icon" :size="21" aria-hidden="true" /></span><span class="text-[.9375rem] font-semibold max-sm:text-sm">{{ r.name }}</span></span>
    </button>
  </div>
  <ul class="mt-auto grid grid-cols-2 gap-2 pt-6 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
    <li v-for="(a, i) in apps" :key="a.name" class="app-key" :class="{ open: role >= a.min }" :style="{ '--i': i, '--c': roles[a.min]!.color, '--k': roles[a.min]!.ink }">
      <span class="app-icon"><component :is="role >= a.min ? a.icon : Lock" :size="18" /></span>{{ a.name }}
    </li>
  </ul>
  <p class="sr-only" role="status">{{ roles[role]!.name }} can open: {{ allowed }}</p>
</template>
