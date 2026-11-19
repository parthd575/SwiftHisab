import { createRouter, createWebHistory } from 'vue-router';
import { roleAtLeast, type Role } from '@pos/shared';
import { isAuthed, role } from '../shared/lib/session.ts';
import type { Key } from '../shared/i18n/index.ts';

declare module 'vue-router' { interface RouteMeta { public?: boolean; min?: Role; bare?: boolean; title?: Key } }

// Every page is lazy: the kitchen board never ships to a phone that only takes orders.
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: () => import('../features/auth/LoginPage.vue'), meta: { public: true, bare: true } },
    { path: '/', redirect: '/floor' },
    { path: '/floor', component: () => import('../features/floor/FloorPage.vue'), meta: { title: 'nav.floor' } },
    { path: '/counter', component: () => import('../features/order/CounterPage.vue'), meta: { min: 'cashier', title: 'nav.counter' } },
    { path: '/order/:id', component: () => import('../features/order/OrderPage.vue'), meta: { bare: true }, props: true },
    { path: '/order/:id/pay', component: () => import('../features/billing/PayPage.vue'), meta: { bare: true }, props: true },
    { path: '/kitchen', component: () => import('../features/kds/KdsPage.vue'), meta: { bare: true } },
    { path: '/dashboard', component: () => import('../features/owner/DashboardPage.vue'), meta: { min: 'manager', title: 'nav.dashboard' } },
    { path: '/today', redirect: '/dashboard' },
    { path: '/manage/menu', component: () => import('../features/manage/MenuPage.vue'), meta: { min: 'manager', title: 'mg.menu' } },
    { path: '/manage/setup', redirect: '/settings/business' },
    { path: '/settings/:section?', component: () => import('../features/settings/SettingsPage.vue'), meta: { title: 'set.title' } },
    { path: '/manage/staff', component: () => import('../features/manage/StaffPage.vue'), meta: { min: 'manager', title: 'mg.staff' } },
    { path: '/more', component: () => import('../features/auth/MorePage.vue'), meta: { title: 'nav.more' } },
    { path: '/:rest(.*)*', redirect: '/floor' },
  ],
});

router.beforeEach((to) => {
  if (!to.meta.public && !isAuthed()) return { path: '/login', query: { next: to.fullPath } };
  if (to.path === '/login' && isAuthed()) return '/floor';
  const min = to.meta.min, r = role();
  if (min && (!r || !roleAtLeast(r, min))) return '/floor';
});
