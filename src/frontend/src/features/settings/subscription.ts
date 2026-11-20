import { BadgeCheck, CircleAlert, Eye, Hourglass, TriangleAlert, type LucideIcon } from 'lucide-vue-next';
import { useQuery } from '@tanstack/vue-query';
import { get } from '../../shared/api/client.ts';
import { isAuthed } from '../../shared/lib/session.ts';
import { t, type Key } from '../../shared/i18n/index.ts';
import type { Subscription } from '../../shared/api/types.ts';

/** Business-wide (not per outlet), so it sits outside the outlet-keyed queries. Changes rarely: refresh every 10 minutes. */
export const useSubscription = () => useQuery<Subscription, Error>({
  queryKey: ['subscription'], queryFn: () => get<Subscription>('/subscription'), staleTime: 10 * 60_000, enabled: () => isAuthed(),
});

export const daysText = (n: number) => (n === 0 ? t('sub.endsToday') : t(n === 1 ? 'sub.dayLeft' : 'sub.daysLeft', { n }));

/** One place decides how a subscription reads and what colour it is, so the chip, the settings page and any banner agree. */
export function subView(s: Subscription): { text: string; short: string; tone: 'ok' | 'accent' | 'danger' | 'neutral'; icon: LucideIcon; status: Key } {
  const plan = t(`sub.plan.${s.plan}` as Key);
  switch (s.status) {
    case 'trial': return { text: t('sub.chip.trial', { plan, days: daysText(s.daysLeft) }), short: t('sub.daysShort', { n: s.daysLeft }), tone: s.daysLeft <= 3 ? 'danger' : 'accent', icon: Hourglass, status: 'sub.status.trial' };
    case 'active': return { text: t('sub.chip.active', { plan }), short: plan, tone: 'ok', icon: BadgeCheck, status: 'sub.status.active' };
    case 'past_due': return { text: t('sub.chip.past_due', { days: daysText(s.daysLeft) }), short: t('sub.daysShort', { n: s.daysLeft }), tone: 'danger', icon: TriangleAlert, status: 'sub.status.past_due' };
    case 'cancelled': return { text: t('sub.chip.cancelled', { days: daysText(s.daysLeft) }), short: t('sub.daysShort', { n: s.daysLeft }), tone: 'neutral', icon: CircleAlert, status: 'sub.status.cancelled' };
    case 'grace': return { text: t('sub.chip.grace', { days: daysText(s.graceDaysLeft) }), short: t('sub.daysShort', { n: s.graceDaysLeft }), tone: 'danger', icon: TriangleAlert, status: 'sub.status.grace' };
    default: return { text: t('sub.chip.expired'), short: t('sub.status.expired'), tone: 'danger', icon: Eye, status: 'sub.status.expired' };
  }
}

/** True when the app should keep reminding people (the banner): 7 days or fewer left, in grace, or view-only. */
export const needsAttention = (s: Subscription) => s.status === 'grace' || s.status === 'expired' || s.daysLeft <= 7;
