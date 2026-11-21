import type { FastifyRequest } from 'fastify';
import { withTenant } from './db.ts';
import { AppError } from './errors.ts';

export interface SubscriptionRow { plan: 'free' | 'pro'; subscriptionStatus: 'trial' | 'active' | 'past_due' | 'cancelled'; subscriptionEndsAt: Date }

/** After the paid period ends there is a grace period with full access, then the account becomes view-only (never locked out). */
export const GRACE_DAYS = 7;

// All dates are worked out here, on the server, in Indian time. Devices only display what they are told: a wrong tablet clock cannot extend or cut a subscription.
const ist = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
const ymd = (d: Date) => ist.format(d);
const dayNum = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;

export function subscriptionOf(t: SubscriptionRow, now = new Date()) {
  const ends = t.subscriptionEndsAt, graceEnds = new Date(ends.getTime() + GRACE_DAYS * 86_400_000);
  const status = now < ends ? t.subscriptionStatus : now < graceEnds ? 'grace' as const : 'expired' as const;
  const today = ymd(now), endsOn = ymd(ends), graceEndsOn = ymd(graceEnds);
  return {
    plan: t.plan, status,
    today, endsOn, graceEndsOn,
    daysLeft: Math.max(0, dayNum(endsOn) - dayNum(today)),                                   // until the paid period ends
    graceDaysLeft: status === 'grace' ? Math.max(0, dayNum(graceEndsOn) - dayNum(today)) : 0, // until the account turns view-only
    readOnly: status === 'expired',
  };
}

const columns = ['plan', 'subscriptionStatus', 'subscriptionEndsAt'] as const;

/** Writes are refused once the grace period is over. Reads, printing past bills and signing in/out keep working. */
export async function assertWritable(req: FastifyRequest): Promise<void> {
  if (req.auth.imp) return;   // a super admin can always fix things, even on an expired account
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' || req.url.split('?')[0]!.endsWith('/reprint')) return;
  const t = await withTenant(req.auth.tenantId, (trx) => trx.selectFrom('tenants').select(columns).where('id', '=', req.auth.tenantId).executeTakeFirstOrThrow());
  if (subscriptionOf(t).readOnly) throw new AppError(402, 'subscription_read_only', 'The subscription has ended, so SwiftHisab is view-only. Contact SwiftHisab support to start it again.');
}
