import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Selectable } from 'kysely';
import { roleAtLeast, type Role } from '@pos/shared';
import { withTenant } from '../lib/db.ts';
import { forbidden, notFound, unauthorized } from '../lib/errors.ts';
import type { OutletsTable } from '../lib/db-types.ts';

export interface AuthContext { userId: string; tenantId: string; role: Role }
export type OutletRow = Selectable<OutletsTable>;

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthContext;
    outlet: OutletRow;
    idem: { claimed: boolean; replay: boolean };
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; tid: string; role: Role; adm?: boolean };
    user: { sub: string; tid: string; role: Role; adm?: boolean };
  }
}

export async function authenticate(req: FastifyRequest): Promise<void> {
  try {
    await req.jwtVerify();
  } catch {
    throw unauthorized('Invalid or expired access token');
  }
  if (req.user.adm || !req.user.tid) throw unauthorized('Invalid or expired access token'); // platform-admin tokens never work on business routes
  req.auth = { userId: req.user.sub, tenantId: req.user.tid, role: req.user.role };
}

export function requireRole(min: Role) {
  return async (req: FastifyRequest): Promise<void> => {
    if (!roleAtLeast(req.auth.role, min)) throw forbidden('insufficient_role', `Requires ${min} or higher`);
  };
}

/** Resolves :outletId, verifies the user may access it, and exposes it as req.outlet. */
export async function outletAccess(req: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const { outletId } = req.params as { outletId: string };
  const { tenantId, userId, role } = req.auth;
  const outlet = await withTenant(tenantId, async (trx) => {
    const o = await trx.selectFrom('outlets').selectAll().where('id', '=', outletId).executeTakeFirst();
    if (!o || role === 'owner') return o;
    const link = await trx.selectFrom('userOutlets').select('outletId')
      .where('userId', '=', userId).where('outletId', '=', outletId).executeTakeFirst();
    return link ? o : 'forbidden';
  });
  if (!outlet) throw notFound('Outlet');
  if (outlet === 'forbidden') throw forbidden('outlet_access_denied', 'You do not have access to this outlet');
  req.outlet = outlet as OutletRow;
}
