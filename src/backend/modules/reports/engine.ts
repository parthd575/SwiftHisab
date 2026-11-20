import { Type } from '@sinclair/typebox';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { withTenant } from '../../lib/db.ts';
import { AppError, notFound } from '../../lib/errors.ts';
import { localDate } from '../../lib/counters.ts';
import { OutletParams, Uuid } from '../../lib/schemas.ts';
import { outletAccess, requireRole } from '../../plugins/auth.ts';
import { reportFor, REPORTS, type Def } from './catalog.ts';

const DAY = 86_400_000;
const csvCell = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;
const humanize = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

/** Reports for the outlet's business type: what is available, and running one (JSON for the screen, CSV for the accountant). */
export const reportEngine: FastifyPluginAsyncTypebox = async (app) => {
  const manager = [outletAccess, requireRole('manager')];
  const tag = ['reports'];
  const typeOf = (req: { auth: { tenantId: string } }) => withTenant(req.auth.tenantId, async (trx) =>
    (await trx.selectFrom('tenants').select('businessType').where('id', '=', req.auth.tenantId).executeTakeFirstOrThrow()).businessType);

  app.get('/outlets/:outletId/reports/catalog', { preHandler: manager, schema: { tags: tag, params: OutletParams } }, async (req) => {
    const type = await typeOf(req);
    return REPORTS.filter((r) => r.types.includes(type)).map((r) => ({ key: r.key, group: r.group, asOf: !!r.asOf, param: r.param ?? null }));
  });

  app.get('/outlets/:outletId/reports/run/:key', {
    preHandler: manager,
    schema: { tags: tag, params: Type.Object({ outletId: Uuid, key: Type.String({ maxLength: 40 }) }), querystring: Type.Object({
      from: Type.Optional(Type.String({ format: 'date' })), to: Type.Optional(Type.String({ format: 'date' })),
      days: Type.Optional(Type.Integer({ minimum: 1, maximum: 730 })), format: Type.Optional(Type.Union([Type.Literal('json'), Type.Literal('csv')])),
    }) },
  }, async (req, reply) => {
    const type = await typeOf(req);
    const def = reportFor(type, req.params.key as never) as Def | undefined;
    if (!def) throw notFound('Report');
    const today = localDate(new Date(), req.outlet.timezone);
    const from = req.query.from ?? today, to = req.query.to ?? today;
    const span = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY) + 1;
    if (span < 1 || span > 366) throw new AppError(400, 'invalid_range', 'Range must be 1-366 days');
    const days = Math.min(req.query.days ?? def.param?.default ?? 30, def.param?.max ?? 730);

    const data = await withTenant(req.auth.tenantId, (trx) => def.run(trx, { outletId: req.outlet.id, tz: req.outlet.timezone, from, to, days }));
    const totals: Record<string, number> = {};
    for (const c of def.columns.filter((x) => x.total)) totals[c.key] = data.reduce((a, r) => a + (Number(r[c.key]) || 0), 0);

    if (req.query.format === 'csv') {
      const cell = (kind: string, v: unknown) => (v === null || v === undefined ? '' : kind === 'money' ? Number(v) / 100 : v);
      const head = def.columns.map((c) => humanize(c.key));
      const body = data.map((r) => def.columns.map((c) => csvCell(cell(c.kind, r[c.key]))).join(','));
      return reply.type('text/csv; charset=utf-8').header('content-disposition', `attachment; filename="${def.key}-${def.asOf ? today : `${from}_${to}`}.csv"`)
        .send([head.map(csvCell).join(','), ...body].join('\n'));
    }
    return { key: def.key, group: def.group, asOf: !!def.asOf, param: def.param ?? null, range: { from, to }, days, columns: def.columns, rows: data, totals };
  });
};
