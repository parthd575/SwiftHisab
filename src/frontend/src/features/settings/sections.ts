import { computed, type Component } from 'vue';
import { BadgeCheck, Boxes, ChefHat, FileBadge, KeyRound, Palette, Percent, Printer, Store } from 'lucide-vue-next';
import { roleAtLeast, type BusinessType, type Role } from '@pos/shared';
import type { Key } from '../../shared/i18n/index.ts';
import { role, session } from '../../shared/lib/session.ts';
import { businessType } from '../../shared/lib/profile.ts';

/** `fields` are the labels inside a section, so search can take someone straight to one setting. */
export interface Section { id: string; label: Key; hint: Key; icon: Component; min?: Role; types?: BusinessType[]; when?: () => boolean; fields: Key[]; tableFields?: Key[] }

/** Appearance is personal (everyone); the rest configure the outlet (managers and owners). */
const SECTIONS: Section[] = [
  { id: 'appearance', label: 'set.appearance', hint: 'set.appearanceHint', icon: Palette, fields: ['set.mode', 'set.accent', 'set.textSize', 'set.language', 'sc.setting'] },
  // Only for people who sign in with email and password; a super admin acting as the business has none to change here.
  { id: 'password', label: 'pwd.title', hint: 'pwd.hint', icon: KeyRound, when: () => !!session.me?.email && !session.me.impersonating, fields: [] },
  { id: 'business', label: 'set.business', hint: 'set.businessHint', icon: Store, min: 'manager', fields: ['set.logo', 'set.phone', 'mg.address', 'set.upi'] },
  { id: 'tax', label: 'set.tax', hint: 'set.taxHint', icon: Percent, min: 'manager', fields: ['mg.prefix', 'mg.taxMode', 'set.defaultGst', 'mg.inclusive', 'set.roundOff', 'mg.sc', 'set.bulkGst'] },
  { id: 'licences', label: 'set.licences', hint: 'set.licencesHint', icon: FileBadge, min: 'manager', fields: ['mg.gstin', 'mg.fssai'] },
  { id: 'stock', label: 'set.stock', hint: 'set.stockHint', icon: Boxes, min: 'manager', types: ['kirana'], fields: ['set.negStock'] },
  { id: 'print', label: 'set.print', hint: 'set.printHint', icon: Printer, min: 'manager', tableFields: ['set.kotFont', 'set.autoKot', 'set.testKot'],
    fields: ['set.paper', 'set.margins', 'set.showLogo', 'set.showPhone', 'set.showGstin', 'set.showFssai', 'set.showHsn', 'set.showTax', 'set.header', 'set.footer', 'set.copies', 'set.autoBill', 'set.testBill'] },
  { id: 'kitchen', label: 'set.kitchen', hint: 'set.kitchenHint', icon: ChefHat, min: 'manager', types: ['restaurant'], fields: ['set.warnMin', 'set.lateMin', 'set.slowMin', 'set.askGuests', 'mg.floors', 'mg.stations'] },
  { id: 'subscription', label: 'sub.title', hint: 'sub.hint', icon: BadgeCheck, min: 'manager', fields: [] },
];
/** The sections this person and this kind of business have. */
export const settingsSections = computed(() => SECTIONS.filter((s) => (!s.min || (role() && roleAtLeast(role()!, s.min))) && (!s.types || s.types.includes(businessType())) && (!s.when || s.when())));
