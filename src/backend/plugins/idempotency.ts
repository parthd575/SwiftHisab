import type { FastifyReply, FastifyRequest } from 'fastify';
import { withTenant } from '../lib/db.ts';
import { sha256 } from '../lib/password.ts';
import { AppError } from '../lib/errors.ts';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * `Idempotency-Key` support: retries of the same request (flaky Wi-Fi, double taps) replay the
 * stored 2xx response instead of repeating side effects. Must run after authentication.
 */
export async function idempotencyStart(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  req.idem = { claimed: false, replay: false };
  const key = req.headers['idempotency-key'];
  if (!MUTATING.has(req.method) || typeof key !== 'string') return;
  if (key.length < 8 || key.length > 128) throw new AppError(400, 'invalid_idempotency_key', 'Idempotency-Key must be 8-128 characters');

  const fingerprint = sha256(`${req.method} ${req.url} ${JSON.stringify(req.body ?? null)}`);
  const { tenantId } = req.auth;
  const existing = await withTenant(tenantId, async (trx) => {
    const inserted = await trx.insertInto('idempotencyKeys')
      .values({ tenantId, key, fingerprint, statusCode: null, response: null })
      .onConflict((oc) => oc.doNothing()).returning('key').executeTakeFirst();
    if (inserted) return null;
    return trx.selectFrom('idempotencyKeys').selectAll().where('key', '=', key).executeTakeFirstOrThrow();
  });
  if (!existing) { req.idem.claimed = true; return; }
  if (existing.fingerprint !== fingerprint) {
    throw new AppError(422, 'idempotency_key_reuse', 'Idempotency-Key was already used with a different request');
  }
  if (existing.statusCode === null) throw new AppError(409, 'request_in_progress', 'A request with this key is still being processed');
  req.idem.replay = true;
  return reply.code(existing.statusCode).header('Idempotent-Replayed', 'true').send(existing.response);
}

export async function idempotencyFinish(req: FastifyRequest, reply: FastifyReply, payload: unknown): Promise<unknown> {
  if (!req.idem?.claimed) return payload;
  const key = req.headers['idempotency-key'] as string;
  const ok = reply.statusCode >= 200 && reply.statusCode < 300;
  await withTenant(req.auth.tenantId, async (trx) => {
    if (ok) {
      await trx.updateTable('idempotencyKeys')
        .set({ statusCode: reply.statusCode, response: typeof payload === 'string' ? payload : JSON.stringify(payload ?? null) })
        .where('key', '=', key).execute();
    } else {
      // Failed requests are not cached, so the client can retry the same key after fixing the cause.
      await trx.deleteFrom('idempotencyKeys').where('key', '=', key).execute();
    }
  });
  return payload;
}
