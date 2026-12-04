import { computed, ref, watch, type Component, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { BookUser, CarFront, ChartNoAxesColumn, ClipboardList, FileSpreadsheet, Package, Plus, Receipt, Armchair, Store, Truck, UserRound } from 'lucide-vue-next';
import { formatMoney, roleAtLeast, type Role } from '@pos/shared';
import { get } from '../shared/api/client.ts';
import { useOutletQuery } from '../shared/api/query.ts';
import type { Customer, ItemRow, Job, StaffUser, TableRow, Vehicle } from '../shared/api/types.ts';
import type { InvoiceRow } from '../features/history/history.ts';
import type { PoRow } from '../features/vendors/purchasing.ts';
import type { Vendor } from '../features/vendors/vendors.ts';
import { reportTitle, tr, type CatalogEntry } from '../features/reports/reports.ts';
import { settingsSections } from '../features/settings/sections.ts';
import { TABLE_STATUS } from '../features/floor/status.ts';
import { allNames, localName, t, type Key } from '../shared/i18n/index.ts';
import { en } from '../shared/i18n/en.ts';
import { spotlight } from '../shared/lib/openLink.ts';
import { businessType } from '../shared/lib/profile.ts';
import { role, session } from '../shared/lib/session.ts';
import { paletteOpen, type PaletteItem } from '../shared/lib/shortcuts.ts';

const DASHBOARD: Key[] = ['dash.sales', 'dash.paidBills', 'dash.avg', 'dash.discounts', 'dash.tax', 'dash.byHour', 'dash.top', 'dash.payments', 'today.cash'];

/** Everything in the business that search can reach, whatever page is open. Lists load when search is first opened, and only those this person may see. */
export function useSearchAll(q: Ref<string>) {
  const router = useRouter();
  const can = (min: Role) => !!role() && roleAtLeast(role()!, min);
  const is = (...types: string[]) => types.includes(businessType());
  const used = ref(false);
  watch(paletteOpen, (o) => { if (o) used.value = true; });
  const list = <T>(path: string, allowed: () => boolean) => useOutletQuery<T[]>(() => path, { stale: 60_000, enabled: () => used.value && allowed() });

  const reports = list<CatalogEntry>('/reports/catalog', () => can('manager'));
  const items = list<ItemRow>('/items', () => can('manager'));
  const vendors = list<Vendor>('/vendors', () => can('cashier'));
  const purchases = list<PoRow>('/purchase-orders', () => can('cashier'));
  const customers = list<Customer>('/customers', () => can('cashier') && is('kirana', 'garage'));
  const vehicles = list<Vehicle>('/vehicles', () => can('cashier') && is('garage'));
  const jobs = list<Job>('/jobs', () => is('garage'));
  const tables = list<TableRow>('/tables', () => is('restaurant'));
  const staff = useQuery<StaffUser[], Error>({ queryKey: ['t', 'users'], queryFn: () => get<StaffUser[]>('/users'), staleTime: 60_000, enabled: computed(() => used.value && !!session.accessToken && can('manager')) });

  // Past bills are too many to keep on the device: the server looks them up once typing pauses.
  const asked = ref('');
  watch(q, (v, _, onCleanup) => { const timer = setTimeout(() => { asked.value = v.trim(); }, 250); onCleanup(() => clearTimeout(timer)); });
  const bills = useOutletQuery<{ rows: InvoiceRow[] }>(() => `/history/invoices?q=${encodeURIComponent(asked.value.slice(0, 60))}`, { stale: 30_000, enabled: () => paletteOpen.value && asked.value.length >= 3 && can('cashier') });

  const go = (to: string) => () => { void router.push(to); };
  const at = (to: string, label: Key) => () => { void router.push(to).then(() => spotlight(t(label))); };
  // English words work too, whatever language the app is in.
  const named = (id: string, k: Key, group: Key, icon: Component, run: () => void, more = ''): PaletteItem => ({ id, label: t(k), group, icon, keywords: `${en[k]} ${more}`, run });

  /** With nothing typed only the sections of Settings are offered; everything else appears as you type. */
  const fixed = (): PaletteItem[] => settingsSections.value.map((s) => named(`set:${s.id}`, s.label, 'cp.settings', s.icon, go(`/settings/${s.id}`), `settings ${t(s.hint)}`));
  const typed = (): PaletteItem[] => [
    ...settingsSections.value.flatMap((s) => [...s.fields, ...(is('restaurant') ? s.tableFields ?? [] : [])].map((k) => ({ ...named(`set:${s.id}:${k}`, k, 'cp.settings', s.icon, at(`/settings/${s.id}`, k), `settings ${en[s.label]}`), hint: t(s.label) }))),
    ...(can('manager') ? [...DASHBOARD, ...(is('restaurant') ? ['dash.channels' as const] : [])].map((k) => named(`dash:${k}`, k, 'nav.dashboard', ChartNoAxesColumn, at('/dashboard', k), 'dashboard')) : []),
    ...(can('manager') ? [
      named('new:item', is('restaurant') ? 'mg.newItem' : 'prod.new', 'cp.actions', Plus, go(`${is('restaurant') ? '/manage/menu' : '/manage/products'}?open=new`), 'add new product item'),
      named('new:staff', 'mg.addStaff', 'cp.actions', Plus, go('/manage/staff?open=new'), 'new user'),
      named('new:vendor', 'vend.new', 'cp.actions', Plus, go('/vendors?open=new'), 'new supplier'),
    ] : []),
    ...(is('kirana', 'garage') && can('cashier') ? [named('new:customer', 'cust.new', 'cp.actions', Plus, go('/customers?open=new'), 'add khata')] : []),
    ...(reports.data.value ?? []).map((r) => ({ id: `rep:${r.key}`, label: reportTitle(r.key), group: 'nav.reports' as const, icon: FileSpreadsheet, keywords: `report ${en[`rep.t.${r.key}` as Key] ?? r.key} ${tr('rep.d', r.key)}`, run: go(`/reports/${r.key}`) })),
    ...(items.data.value ?? []).map((i) => ({ id: `edit:${i.id}`, label: localName(i), group: (is('restaurant') ? 'mg.menu' : is('garage') ? 'nav.services' : 'nav.products') as Key, icon: Package, hint: formatMoney(i.basePricePaise), keywords: `${allNames(i)} ${i.barcode ?? ''}`, run: go(`${is('restaurant') ? '/manage/menu' : '/manage/products'}?open=${i.id}`) })),
    ...(customers.data.value ?? []).map((c) => ({ id: `cust:${c.id}`, label: c.name, group: 'nav.customers' as const, icon: BookUser, hint: c.phone ?? undefined, keywords: c.phone ?? '', run: go(`/customers/${c.id}`) })),
    ...(vehicles.data.value ?? []).map((v) => ({ id: `veh:${v.id}`, label: v.regNo, group: 'nav.vehicles' as const, icon: CarFront, hint: v.ownerName ?? undefined, keywords: `${v.make ?? ''} ${v.model ?? ''} ${v.ownerName ?? ''} ${v.ownerPhone ?? ''}`, run: go(`/vehicles/${v.id}`) })),
    ...(jobs.data.value ?? []).map((j) => ({ id: `job:${j.id}`, label: `#${j.jobNo} ${j.regNo}`, group: 'nav.jobs' as const, icon: ClipboardList, hint: j.ownerName ?? undefined, keywords: `${j.make ?? ''} ${j.model ?? ''} ${j.ownerName ?? ''} ${j.ownerPhone ?? ''}`, run: go(`/jobs/${j.id}`) })),
    ...(tables.data.value ?? []).filter((x) => x.status !== 'cleaning').map((x) => ({ id: `table:${x.id}`, label: x.name, group: 'cp.tables' as const, icon: Armchair, hint: t(TABLE_STATUS[x.status].label), keywords: 'table', run: go(`/floor?open=${x.id}`) })),
    ...(vendors.data.value ?? []).map((v) => ({ id: `vendor:${v.id}`, label: v.name, group: 'nav.vendors' as const, icon: Store, hint: v.category ?? undefined, keywords: `vendor supplier ${v.phone ?? ''} ${v.category ?? ''} ${v.contactPerson ?? ''}`, run: go(`/vendors/${v.id}`) })),
    ...(purchases.data.value ?? []).map((p) => ({ id: `po:${p.id}`, label: t('po.title', { n: p.poNo }), group: 'po.orders' as const, icon: Truck, hint: p.vendorName, keywords: `purchase ${p.vendorName}`, run: go(`/purchase/${p.id}`) })),
    ...(staff.data.value ?? []).map((u) => ({ id: `staff:${u.id}`, label: u.name, group: 'cp.staff' as const, icon: UserRound, hint: t(`mg.role.${u.role}`), keywords: `staff ${u.staffCode ?? ''} ${u.email ?? ''}`, run: go(`/manage/staff?open=${u.id}`) })),
  ];
  /** Bills the server found for these words, so they are shown as they come and not matched again. */
  const found = (): PaletteItem[] => (asked.value === q.value.trim() && asked.value.length >= 3 ? bills.data.value?.rows ?? [] : []).slice(0, 6).map((b) => ({
    id: `bill:${b.id}`, label: [b.number, b.customerName ?? b.regNo].filter(Boolean).join(' · '), group: 'nav.history' as const, icon: Receipt, hint: formatMoney(b.totalPaise), run: go(`/history/invoices/${b.id}`),
  }));
  return { fixed, typed, found };
}
