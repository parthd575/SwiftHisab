import { createRouter, createWebHistory } from 'vue-router';
import { roleAtLeast, type BusinessType, type Role } from '@pos/shared';
import { isAdmin, isAuthed, role } from '../shared/lib/session.ts';
import { businessType, homePath } from '../shared/lib/profile.ts';
import type { Key } from '../shared/i18n/index.ts';

declare module 'vue-router' { interface RouteMeta { public?: boolean; admin?: boolean; types?: BusinessType[]; min?: Role; bare?: boolean; title?: Key } }

// Every page is lazy: the kitchen board never ships to a phone that only takes orders.
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: () => import('../features/auth/LoginPage.vue'), meta: { public: true, bare: true } },
    { path: '/impersonate', component: () => import('../features/admin/ImpersonatePage.vue'), meta: { public: true, bare: true } },
    { path: '/admin/login', component: () => import('../features/admin/AdminLoginPage.vue'), meta: { admin: true, bare: true } },
    { path: '/admin', component: () => import('../features/admin/ClientsPage.vue'), meta: { admin: true, bare: true } },
    { path: '/admin/clients/:id', component: () => import('../features/admin/ClientPage.vue'), meta: { admin: true, bare: true }, props: true },
    { path: '/', redirect: () => homePath() },
    { path: '/floor', component: () => import('../features/floor/FloorPage.vue'), meta: { types: ['restaurant'], title: 'nav.floor' } },
    { path: '/counter', component: () => import('../features/order/CounterPage.vue'), meta: { types: ['restaurant'], min: 'cashier', title: 'nav.counter' } },
    { path: '/order/:id', component: () => import('../features/order/OrderPage.vue'), meta: { types: ['restaurant'], bare: true }, props: true },
    { path: '/order/:id/pay', component: () => import('../features/billing/PayPage.vue'), meta: { bare: true }, props: true },
    { path: '/kitchen', component: () => import('../features/kds/KdsPage.vue'), meta: { types: ['restaurant'], bare: true } },
    { path: '/dashboard', component: () => import('../features/owner/DashboardPage.vue'), meta: { min: 'manager', title: 'nav.dashboard' } },
    { path: '/today', redirect: '/dashboard' },
    { path: '/jobs', component: () => import('../features/garage/JobsPage.vue'), meta: { types: ['garage'], title: 'nav.jobs' } },
    { path: '/jobs/:id', component: () => import('../features/garage/JobPage.vue'), meta: { types: ['garage'], title: 'nav.jobs' }, props: true },
    { path: '/vehicles', component: () => import('../features/garage/VehiclesPage.vue'), meta: { types: ['garage'], title: 'nav.vehicles' } },
    { path: '/vehicles/:id', component: () => import('../features/history/VehiclePage.vue'), meta: { types: ['garage'], min: 'cashier', title: 'nav.vehicles' }, props: true },
    { path: '/sell', component: () => import('../features/sell/SellPage.vue'), meta: { types: ['kirana'], min: 'cashier', title: 'nav.sell' } },
    { path: '/customers', component: () => import('../features/customers/CustomersPage.vue'), meta: { types: ['kirana', 'garage'], min: 'cashier', title: 'nav.customers' } },
    { path: '/customers/:id', component: () => import('../features/history/CustomerHistoryPage.vue'), meta: { types: ['kirana', 'garage'], min: 'cashier', title: 'nav.customers' }, props: true },
    { path: '/history', component: () => import('../features/history/HistoryPage.vue'), meta: { min: 'cashier', title: 'nav.history' } },
    { path: '/history/invoices/:id', component: () => import('../features/history/InvoiceView.vue'), meta: { min: 'cashier', title: 'nav.history' }, props: true },
    { path: '/history/jobs/:id', component: () => import('../features/history/JobView.vue'), meta: { types: ['garage'], min: 'cashier', title: 'nav.history' }, props: true },
    { path: '/manage/products', component: () => import('../features/products/ProductsPage.vue'), meta: { types: ['kirana', 'garage'], min: 'manager', title: 'nav.products' } },
    { path: '/orders/open', component: () => import('../features/orders/OpenOrdersPage.vue'), meta: { min: 'cashier', title: 'today.open' } },
    { path: '/stock', component: () => import('../features/stock/StockPage.vue'), meta: { types: ['kirana', 'garage'], min: 'manager', title: 'nav.stock' } },
    { path: '/manage/menu', component: () => import('../features/manage/MenuPage.vue'), meta: { types: ['restaurant'], min: 'manager', title: 'mg.menu' } },
    { path: '/manage/setup', redirect: '/settings/business' },
    { path: '/settings/:section?', component: () => import('../features/settings/SettingsPage.vue'), meta: { title: 'set.title' } },
    { path: '/reports', component: () => import('../features/reports/ReportsPage.vue'), meta: { min: 'manager', title: 'nav.reports' } },
    { path: '/reports/:key2', component: () => import('../features/reports/ReportPage.vue'), meta: { min: 'manager', title: 'nav.reports' }, props: (r) => ({ key2: r.params.key2 }) },
    { path: '/vendors', component: () => import('../features/vendors/VendorsPage.vue'), meta: { min: 'cashier', title: 'nav.vendors' } },
    { path: '/vendors/:id', component: () => import('../features/vendors/VendorPage.vue'), meta: { min: 'cashier', title: 'nav.vendors' }, props: true },
    { path: '/purchase/:id', component: () => import('../features/vendors/PurchasePage.vue'), meta: { min: 'cashier', title: 'nav.vendors' }, props: true },
    { path: '/manage/staff', component: () => import('../features/manage/StaffPage.vue'), meta: { min: 'manager', title: 'mg.staff' } },
    { path: '/more', component: () => import('../features/auth/MorePage.vue'), meta: { title: 'nav.more' } },
    { path: '/:rest(.*)*', redirect: () => homePath() },
  ],
});

router.beforeEach((to) => {
  // Platform-admin screens have their own sign-in; they never touch (or are blocked by) a business session.
  if (to.meta.admin) {
    if (to.path === '/admin/login') return isAdmin() ? '/admin' : true;
    return isAdmin() ? true : '/admin/login';
  }
  if (!to.meta.public && !isAuthed()) return { path: '/login', query: { next: to.fullPath } };
  if (to.path === '/login' && isAuthed()) return homePath();
  if (to.meta.types && !to.meta.types.includes(businessType())) return homePath(); // e.g. a garage never sees the table floor
  const min = to.meta.min, r = role();
  if (min && (!r || !roleAtLeast(r, min))) return homePath();
});
