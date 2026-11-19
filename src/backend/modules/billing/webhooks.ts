import { createHmac, timingSafeEqual } from 'node:crypto';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { sql } from 'kysely';
import { audit } from '../../lib/audit.ts';
import { config } from '../../lib/config.ts';
import { db, withTenant } from '../../lib/db.ts';
import { AppError, notFound } from '../../lib/errors.ts';
import { invoiceForOrder, paidPaise, settleOrder } from './service.ts';

declare module 'fastify' { interface FastifyRequest { rawBody?: string } }

const PROVIDERS = new Set(['razorpay', 'cashfree', 'test']);

function validSignature(raw: string, signature: string | undefined): boolean {
  if (!signature) return false;
  const expected = createHmac('sha256', config.webhookSecret).update(raw).digest();
  const given = Buffer.from(signature, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Gateway webhook: signature-verified over the raw body, idempotent on redelivery, and
 * defensive about amount mismatches and late payments after an order is already settled.
 * (Real gateway payload mapping plugs in here behind the same internal shape.)
 */
export const webhookRoutes: FastifyPluginAsyncTypebox = async (app) => {
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    req.rawBody = body as string;
    try { done(null, JSON.parse(body as string)); } catch { done(new AppError(400, 'invalid_json', 'Malformed JSON body'), undefined); }
  });

  app.post('/webhooks/payments/:provider', {
    schema: {
      tags: ['webhooks'], security: [],
      params: Type.Object({ provider: Type.String() }),
      body: Type.Object({
        eventId: Type.String({ minLength: 1, maxLength: 100 }), paymentId: Type.String({ format: 'uuid' }),
        status: Type.Union([Type.Literal('captured'), Type.Literal('failed')]), amountPaise: Type.Integer({ minimum: 1 }),
        providerRef: Type.Optional(Type.String({ maxLength: 100 })),
      }),
    },
  }, async (req) => {
    if (!PROVIDERS.has(req.params.provider)) throw notFound('Provider');
    if (!validSignature(req.rawBody ?? '', req.headers['x-signature'] as string | undefined)) {
      throw new AppError(401, 'invalid_signature', 'Webhook signature verification failed');
    }
    const b = req.body;
    const { rows } = await sql<{ tenantId: string; outletId: string }>`select * from payment_context(${b.paymentId}::uuid)`.execute(db);
    const ctx = rows[0];
    if (!ctx) throw notFound('Payment');

    return withTenant(ctx.tenantId, async (trx) => {
      const p = await trx.selectFrom('payments').selectAll().where('id', '=', b.paymentId).forUpdate().executeTakeFirstOrThrow();
      if (p.status === 'captured') return { accepted: true, duplicate: true };
      if (b.status === 'failed') {
        await trx.updateTable('payments').set({ status: 'failed', payload: JSON.stringify(b) }).where('id', '=', p.id).execute();
        return { accepted: true };
      }
      if (b.amountPaise !== p.amountPaise) {
        await audit(trx, { tenantId: ctx.tenantId, outletId: ctx.outletId, action: 'payment.amount_mismatch', entityType: 'payment', entityId: p.id,
          data: { expectedPaise: p.amountPaise, receivedPaise: b.amountPaise, eventId: b.eventId } });
        return { accepted: false, reason: 'amount_mismatch' };
      }
      await trx.updateTable('payments').set({
        status: 'captured', provider: req.params.provider, providerRef: b.providerRef ?? b.eventId, payload: JSON.stringify(b), capturedAt: new Date(),
      }).where('id', '=', p.id).execute();

      const order = await trx.selectFrom('orders').selectAll().where('id', '=', p.orderId).forUpdate().executeTakeFirstOrThrow();
      const invoice = await invoiceForOrder(trx, order.id);
      const paid = await paidPaise(trx, order.id);
      if (invoice && paid > invoice.totalPaise) {
        await audit(trx, { tenantId: ctx.tenantId, outletId: ctx.outletId, action: 'payment.overpaid', entityType: 'order', entityId: order.id,
          data: { paidPaise: paid, totalPaise: invoice.totalPaise, paymentId: p.id } });
      }
      if (invoice && order.status === 'billed' && paid >= invoice.totalPaise) await settleOrder(trx, order, order.captainId ?? p.createdBy ?? order.id);
      return { accepted: true };
    });
  });
};
