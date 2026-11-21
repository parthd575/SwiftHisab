import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { OutletParams } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';
import { TARGETS, translateName } from './service.ts';

export const translateRoutes: FastifyPluginAsyncTypebox = async (app) => {
  // Suggestions for the Gujarati / Hindi name fields. Managers (who edit the catalogue) only; capped per minute.
  app.post('/outlets/:outletId/translate', {
    preHandler: [outletAccess, requireRole('manager')],
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    schema: {
      tags: ['catalog'], params: OutletParams,
      body: Type.Object({ text: Type.String({ minLength: 1, maxLength: 80 }), langs: Type.Optional(Type.Array(Type.Union(TARGETS.map((l) => Type.Literal(l))), { minItems: 1 })) }),
    },
  }, async (req) => ({ names: await translateName(req.body.text.trim(), req.body.langs ?? TARGETS) }));
};
