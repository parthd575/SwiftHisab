import type { BusinessType } from '@pos/shared';
import { ShoppingBasket, UtensilsCrossed, Wrench, type LucideIcon } from 'lucide-vue-next';
import type { Key } from '../i18n/index.ts';
import { session } from './session.ts';

/** Where each kind of business lands after sign-in. The type itself comes from the server (/me), set by the platform admin. */
export const HOME: Record<BusinessType, string> = { restaurant: '/floor', kirana: '/sell', garage: '/jobs' };

export const businessType = (): BusinessType => session.me?.businessType ?? 'restaurant';
export const homePath = (): string => HOME[businessType()];

/** One description of each business type, used by the login panel, the admin and settings. */
export const TYPE_META: Record<BusinessType, { icon: LucideIcon; label: Key; blurb: Key }> = {
  restaurant: { icon: UtensilsCrossed, label: 'biz.restaurant', blurb: 'login.f1' },
  garage: { icon: Wrench, label: 'biz.garage', blurb: 'login.f2' },
  kirana: { icon: ShoppingBasket, label: 'biz.kirana', blurb: 'login.f3' },
};
