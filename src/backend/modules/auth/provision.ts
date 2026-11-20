import { uuidv7, type BusinessType } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { withTenant, type Trx } from '../../lib/db.ts';

export interface NewBusiness {
  tenantName: string; slug: string; businessType?: BusinessType; contactPhone?: string; city?: string;
  plan?: 'free' | 'pro'; trialDays?: number;
  outlet: { name: string; address?: string; stateCode?: string; gstin?: string; fssaiNumber?: string; invoicePrefix?: string };
  owner: { name: string; email: string; passwordHash: string };
}

/**
 * Creates a business with its first outlet and owner. Shared by self-registration and the platform admin, so both start identical.
 * `run` receives the open transaction (already scoped to the new tenant) so the caller can issue tokens in the same unit of work.
 */
export async function createBusiness<T>(b: NewBusiness, actor: string | null, run?: (trx: Trx, ids: { tenantId: string; outletId: string; ownerId: string }) => Promise<T>) {
  const ids = { tenantId: uuidv7(), outletId: uuidv7(), ownerId: uuidv7() };
  const { tenantId, outletId, ownerId } = ids;
  const out = await withTenant(tenantId, async (trx) => {
    await trx.insertInto('tenants').values({
      id: tenantId, slug: b.slug, name: b.tenantName, businessType: b.businessType ?? 'restaurant',
      contactPhone: b.contactPhone ?? null, city: b.city ?? null,
      ...(b.plan ? { plan: b.plan } : {}),
      ...(b.trialDays !== undefined ? { subscriptionEndsAt: new Date(Date.now() + b.trialDays * 86_400_000) } : {}),
    }).execute();
    await trx.insertInto('outlets').values({
      id: outletId, tenantId, name: b.outlet.name, address: b.outlet.address ?? null,
      stateCode: b.outlet.stateCode ?? '24', gstin: b.outlet.gstin ?? null,
      fssaiNumber: b.outlet.fssaiNumber ?? null, invoicePrefix: b.outlet.invoicePrefix ?? 'A', upiVpa: null,
    }).execute();
    await trx.insertInto('users').values({
      id: ownerId, tenantId, name: b.owner.name, email: b.owner.email.toLowerCase(), passwordHash: b.owner.passwordHash,
      staffCode: null, pinHash: null, role: 'owner', lockedUntil: null,
    }).execute();
    await audit(trx, { tenantId, outletId, actorId: actor ?? ownerId, action: 'tenant.registered', entityType: 'tenant', entityId: tenantId, data: { businessType: b.businessType ?? 'restaurant' } });
    return run ? await run(trx, ids) : undefined as T;
  });
  return { ...ids, out };
}
