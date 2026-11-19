import { Armchair, ChartNoAxesColumn, ChefHat, Ellipsis, ReceiptText, UtensilsCrossed, Users } from 'lucide-vue-next';
import type { Component } from 'vue';
import type { Role } from '@pos/shared';
import type { Key } from '../shared/i18n/index.ts';

export interface NavItem { to: string; label: Key; icon: Component; group: 'operate' | 'insights' | 'manage'; min?: Role; phone?: boolean }

/** Single source of truth: the desktop sidebar shows every item, grouped; the phone bar shows the `phone` ones plus More. */
export const NAV: NavItem[] = [
  { to: '/floor', label: 'nav.floor', icon: Armchair, group: 'operate', phone: true },
  { to: '/counter', label: 'nav.counter', icon: ReceiptText, group: 'operate', min: 'cashier', phone: true },
  { to: '/kitchen', label: 'nav.kitchen', icon: ChefHat, group: 'operate', phone: true },
  { to: '/dashboard', label: 'nav.dashboard', icon: ChartNoAxesColumn, group: 'insights', min: 'manager', phone: true },
  { to: '/manage/menu', label: 'mg.menu', icon: UtensilsCrossed, group: 'manage', min: 'manager' },
  { to: '/manage/staff', label: 'mg.staff', icon: Users, group: 'manage', min: 'manager' },
];
export const MORE: NavItem = { to: '/more', label: 'nav.more', icon: Ellipsis, group: 'manage', phone: true };
