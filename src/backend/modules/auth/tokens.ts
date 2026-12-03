import type { FastifyInstance } from 'fastify';
import type { Role } from '@pos/shared';
import { uuidv7 } from '@pos/shared';
import { config } from '../../lib/config.ts';
import type { Trx } from '../../lib/db.ts';
import { randomToken, sha256 } from '../../lib/password.ts';

export interface TokenSubject { id: string; tenantId: string; role: Role }

export async function issueTokens(app: FastifyInstance, trx: Trx, user: TokenSubject) {
  const sessionId = uuidv7();
  const accessToken = app.jwt.sign({ sub: user.id, tid: user.tenantId, role: user.role, sid: sessionId });
  // Refresh token embeds the tenant id so the lookup can set tenant context before touching RLS tables.
  const refreshToken = `${user.tenantId}.${randomToken()}`;
  await trx.insertInto('refreshTokens').values({
    id: sessionId, tenantId: user.tenantId, userId: user.id, tokenHash: sha256(refreshToken),
    expiresAt: new Date(Date.now() + config.refreshTokenTtlDays * 86_400_000),
  }).execute();
  return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: 900 };
}
