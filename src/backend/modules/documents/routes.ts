import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { uuidv7 } from '@pos/shared';
import { audit } from '../../lib/audit.ts';
import { withTenant } from '../../lib/db.ts';
import { notFound, unprocessable } from '../../lib/errors.ts';
import { OutletParams } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';

const Kind = Type.Union([Type.Literal('gst'), Type.Literal('fssai')]);
const MAX_BYTES = 2 * 1024 * 1024;
const startsWith = (b: Buffer, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);
// Trust the file's own bytes, not the name or the type the browser claims.
const SNIFF: Record<string, (b: Buffer) => boolean> = {
  'image/png': (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]),
  'image/jpeg': (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  'image/webp': (b) => startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8),
  'application/pdf': (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46]),
};
const KindParams = Type.Object({ outletId: Type.String({ format: 'uuid' }), kind: Kind });

/** GST / FSSAI certificates (image or PDF) kept with the business. Anyone signed in to the outlet can view; only the owner changes them. */
export const documentRoutes: FastifyPluginAsyncTypebox = async (app) => {
  const base = '/outlets/:outletId/documents';

  app.get(base, { preHandler: [outletAccess, requireRole('manager')], schema: { tags: ['outlets'], params: OutletParams } }, async (req) =>
    withTenant(req.auth.tenantId, (trx) => trx.selectFrom('outletDocuments').select(['kind', 'filename', 'mime', 'sizeBytes', 'uploadedAt'])
      .where('outletId', '=', req.outlet.id).orderBy('kind').execute()));

  app.put(`${base}/:kind`, {
    preHandler: [outletAccess, requireRole('owner')],
    bodyLimit: 3 * 1024 * 1024,
    schema: { tags: ['outlets'], params: KindParams, body: Type.Object({
      filename: Type.String({ minLength: 1, maxLength: 120 }),
      mime: Type.Union(Object.keys(SNIFF).map((m) => Type.Literal(m))),
      data: Type.String({ minLength: 8, maxLength: Math.ceil(MAX_BYTES * 1.4) }),   // base64
    }) },
  }, async (req, reply) => {
    const bytes = Buffer.from(req.body.data, 'base64');
    if (bytes.length > MAX_BYTES) throw unprocessable('file_too_large', 'The file must be 2 MB or smaller');
    if (!SNIFF[req.body.mime]!(bytes)) throw unprocessable('invalid_file', 'The file is not a valid image or PDF');
    const filename = req.body.filename.replace(/[\\/\r\n"]/g, '_');
    const row = await withTenant(req.auth.tenantId, async (trx) => {
      const r = await trx.insertInto('outletDocuments').values({
        id: uuidv7(), tenantId: req.auth.tenantId, outletId: req.outlet.id, kind: req.params.kind, filename, mime: req.body.mime, sizeBytes: bytes.length, data: bytes, uploadedBy: req.auth.userId,
      }).onConflict((oc) => oc.columns(['outletId', 'kind']).doUpdateSet({ filename, mime: req.body.mime, sizeBytes: bytes.length, data: bytes, uploadedBy: req.auth.userId, uploadedAt: new Date() }))
        .returning(['kind', 'filename', 'mime', 'sizeBytes', 'uploadedAt']).executeTakeFirstOrThrow();
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'outlet.document_saved', entityType: 'outlet', entityId: req.outlet.id, data: { kind: req.params.kind, filename, sizeBytes: bytes.length } });
      return r;
    });
    return reply.code(200).send(row);
  });

  app.get(`${base}/:kind/file`, { preHandler: [outletAccess, requireRole('manager')], schema: { tags: ['outlets'], params: KindParams } }, async (req, reply) => {
    const d = await withTenant(req.auth.tenantId, (trx) => trx.selectFrom('outletDocuments').select(['filename', 'mime', 'data'])
      .where('outletId', '=', req.outlet.id).where('kind', '=', req.params.kind).executeTakeFirst());
    if (!d) throw notFound('Document');
    return reply.header('content-type', d.mime).header('content-disposition', `inline; filename="${d.filename}"`).header('cache-control', 'private, no-store').send(d.data);
  });

  app.delete(`${base}/:kind`, { preHandler: [outletAccess, requireRole('owner')], schema: { tags: ['outlets'], params: KindParams } }, async (req, reply) => {
    await withTenant(req.auth.tenantId, async (trx) => {
      const r = await trx.deleteFrom('outletDocuments').where('outletId', '=', req.outlet.id).where('kind', '=', req.params.kind).executeTakeFirst();
      if (!Number(r.numDeletedRows)) throw notFound('Document');
      await audit(trx, { tenantId: req.auth.tenantId, outletId: req.outlet.id, actorId: req.auth.userId, action: 'outlet.document_removed', entityType: 'outlet', entityId: req.outlet.id, data: { kind: req.params.kind } });
    });
    return reply.code(204).send();
  });
};
