import { Armchair, BookUser, History, FileSpreadsheet, Store, Boxes, CarFront, ClipboardList, Wrench, ChartNoAxesColumn, ChefHat, Ellipsis, Package, ReceiptText, ScanBarcode, UtensilsCrossed, Users } from 'lucide-vue-next';
import type { Component } from 'vue';
import { computed } from 'vue';
import type { BusinessType, Role } from '@pos/shared';
import { businessType } from '../shared/lib/profile.ts';
import type { Key } from '../shared/i18n/index.ts';

export interface NavItem { types?: BusinessType[]; to: string; label: Key; icon: Component; group: 'operate' | 'insights' | 'manage'; min?: Role; phone?: boolean; digit?: string; go?: Key }

/** Single source of truth: the desktop sidebar shows every item, grouped; the phone bar shows the `phone` ones plus More. */
export const NAV: NavItem[] = [
  { types: ['restaurant'], to: '/floor', digit: '1', go: 'sc.go.floor', label: 'nav.floor', icon: Armchair, group: 'operate', phone: true },
  { types: ['restaurant'], to: '/counter', digit: '2', go: 'sc.go.counter', label: 'nav.counter', icon: ReceiptText, group: 'operate', min: 'cashier', phone: true },
  { types: ['restaurant'], to: '/kitchen', digit: '3', go: 'sc.go.kitchen', label: 'nav.kitchen', icon: ChefHat, group: 'operate', phone: true },
  { types: ['garage'], to: '/jobs', digit: '1', go: 'sc.go.jobs', label: 'nav.jobs', icon: ClipboardList, group: 'operate', phone: true },
  { types: ['garage'], to: '/vehicles', digit: '2', go: 'sc.go.vehicles', label: 'nav.vehicles', icon: CarFront, group: 'operate', phone: true },
  { types: ['kirana'], to: '/sell', digit: '4', go: 'sc.go.sell', label: 'nav.sell', icon: ScanBarcode, group: 'operate', phone: true },
  { types: ['kirana', 'garage'], to: '/customers', digit: '5', go: 'sc.go.customers', label: 'nav.customers', icon: BookUser, group: 'operate', min: 'cashier', phone: true },
  { to: '/dashboard', digit: '4', go: 'sc.go.dashboard', label: 'nav.dashboard', icon: ChartNoAxesColumn, group: 'insights', min: 'manager', phone: true },
  { to: '/history', digit: '4', go: 'sc.go.history', label: 'nav.history', icon: History, group: 'insights', min: 'cashier' },
  { to: '/reports', digit: '4', go: 'sc.go.reports', label: 'nav.reports', icon: FileSpreadsheet, group: 'insights', min: 'manager' },
  { types: ['restaurant'], to: '/manage/menu', digit: '5', go: 'sc.go.menu', label: 'mg.menu', icon: UtensilsCrossed, group: 'manage', min: 'manager' },
  { types: ['kirana'], to: '/manage/products', digit: '5', go: 'sc.go.products', label: 'nav.products', icon: Package, group: 'manage', min: 'manager' },
  { types: ['garage'], to: '/manage/products', digit: '5', go: 'sc.go.services', label: 'nav.services', icon: Wrench, group: 'manage', min: 'manager' },
  { types: ['kirana', 'garage'], to: '/stock', digit: '6', go: 'sc.go.stock', label: 'nav.stock', icon: Boxes, group: 'manage', min: 'manager' },
  { to: '/vendors', digit: '6', go: 'sc.go.vendors', label: 'nav.vendors', icon: Store, group: 'manage', min: 'cashier' },
  { to: '/manage/staff', digit: '6', go: 'sc.go.staff', label: 'mg.staff', icon: Users, group: 'manage', min: 'manager' },
];
/** The items this business type sees, numbered 1..n so Alt+number always matches what is on screen. */
export const navItems = computed(() => NAV.filter((n) => !n.types || n.types.includes(businessType())).map((n, i) => ({ ...n, digit: i < 9 ? String(i + 1) : '' })));   // only Alt+1..9 exist; later items are reached by click or the search box
export const MORE: NavItem = { to: '/more', label: 'nav.more', icon: Ellipsis, group: 'manage', phone: true };
/** Settings sits at the foot of the sidebar rather than in the list, but still gets the next Alt+number. */
export const settingsDigit = computed(() => (navItems.value.length < 9 ? String(navItems.value.length + 1) : ''));
