import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import type { Trx } from './db.ts';

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).sort().filter((k) => obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export interface AuditEntry {
  tenantId: string;
  outletId?: string | null;
  actorId?: string | null;
  approverId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  data?: Record<string, unknown>;
}

export function auditHash(prev: string, e: {
  seq: number; tenantId: string; outletId: string | null; actorId: string | null; approverId: string | null;
  action: string; entityType: string | null; entityId: string | null; data: unknown; createdAt: string;
}): string {
  return createHash('sha256').update(prev + canonicalJson(e)).digest('hex');
}

/**
 * Appends a hash-chained audit record in the caller's transaction. The per-tenant head row is
 * locked, so chain order matches commit order and tampering/deletion is detectable.
 */
export async function audit(trx: Trx, entry: AuditEntry): Promise<void> {
  await trx.insertInto('auditHeads').values({ tenantId: entry.tenantId }).onConflict((oc) => oc.doNothing()).execute();
  const head = await trx.selectFrom('auditHeads').selectAll().where('tenantId', '=', entry.tenantId).forUpdate().executeTakeFirstOrThrow();
  const seq = head.lastSeq + 1;
  const createdAt = new Date();
  const row = {
    seq, tenantId: entry.tenantId, outletId: entry.outletId ?? null, actorId: entry.actorId ?? null,
    approverId: entry.approverId ?? null, action: entry.action, entityType: entry.entityType ?? null,
    entityId: entry.entityId ?? null, data: entry.data ?? {}, createdAt: createdAt.toISOString(),
  };
  const hash = auditHash(head.lastHash, row);
  await trx.insertInto('auditLog').values({
    tenantId: entry.tenantId, seq, outletId: row.outletId, actorId: row.actorId, approverId: row.approverId,
    action: row.action, entityType: row.entityType, entityId: row.entityId, data: JSON.stringify(row.data),
    prevHash: head.lastHash, hash, createdAt,
  }).execute();
  await trx.updateTable('auditHeads').set({ lastSeq: seq, lastHash: hash }).where('tenantId', '=', entry.tenantId).execute();
}

export async function verifyAuditChain(trx: Trx, tenantId: string): Promise<{ ok: boolean; checked: number; brokenAtSeq?: number }> {
  const rows = await trx.selectFrom('auditLog').selectAll().where('tenantId', '=', tenantId).orderBy('seq').execute();
  let prev = '0'.repeat(64);
  for (const r of rows) {
    const expected = auditHash(prev, {
      seq: r.seq, tenantId: r.tenantId, outletId: r.outletId, actorId: r.actorId, approverId: r.approverId,
      action: r.action, entityType: r.entityType, entityId: r.entityId, data: r.data, createdAt: r.createdAt.toISOString(),
    });
    if (r.prevHash !== prev || r.hash !== expected) return { ok: false, checked: rows.length, brokenAtSeq: r.seq };
    prev = r.hash;
  }
  const head = await trx.selectFrom('auditHeads').select(['lastSeq', 'lastHash']).where('tenantId', '=', tenantId).executeTakeFirst();
  if (head && (head.lastSeq !== rows.length || head.lastHash !== prev)) return { ok: false, checked: rows.length, brokenAtSeq: rows.length };
  return { ok: true, checked: rows.length };
}

export { sql };
