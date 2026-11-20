import { Armchair, ChartNoAxesColumn, ChefHat, Ellipsis, ReceiptText, UtensilsCrossed, Users } from 'lucide-vue-next';
import type { Component } from 'vue';
import type { Role } from '@pos/shared';
import type { Key } from '../shared/i18n/index.ts';

export interface NavItem { to: string; label: Key; icon: Component; group: 'operate' | 'insights' | 'manage'; min?: Role; phone?: boolean; digit?: string; go?: Key }

/** Single source of truth: the desktop sidebar shows every item, grouped; the phone bar shows the `phone` ones plus More. */
export const NAV: NavItem[] = [
  { to: '/floor', digit: '1', go: 'sc.go.floor', label: 'nav.floor', icon: Armchair, group: 'operate', phone: true },
  { to: '/counter', digit: '2', go: 'sc.go.counter', label: 'nav.counter', icon: ReceiptText, group: 'operate', min: 'cashier', phone: true },
  { to: '/kitchen', digit: '3', go: 'sc.go.kitchen', label: 'nav.kitchen', icon: ChefHat, group: 'operate', phone: true },
  { to: '/dashboard', digit: '4', go: 'sc.go.dashboard', label: 'nav.dashboard', icon: ChartNoAxesColumn, group: 'insights', min: 'manager', phone: true },
  { to: '/manage/menu', digit: '5', go: 'sc.go.menu', label: 'mg.menu', icon: UtensilsCrossed, group: 'manage', min: 'manager' },
  { to: '/manage/staff', digit: '6', go: 'sc.go.staff', label: 'mg.staff', icon: Users, group: 'manage', min: 'manager' },
];
export const MORE: NavItem = { to: '/more', label: 'nav.more', icon: Ellipsis, group: 'manage', phone: true };
/** Settings sits in the header rather than the sidebar, but still gets its Alt+number. */
export const SETTINGS_DIGIT = '7';
