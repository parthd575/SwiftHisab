import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { get } from '../../shared/api/client.ts';
import { outletId, session } from '../../shared/lib/session.ts';
import { outletPath, useOutletQuery } from '../../shared/api/query.ts';
import { formatMoney } from '@pos/shared';
import { t, type Key } from '../../shared/i18n/index.ts';

export type ColKind = 'text' | 'int' | 'qty' | 'money' | 'pct' | 'date';
export interface Col { key: string; kind: ColKind; total?: boolean }
export type Group = 'sales' | 'tax' | 'staff' | 'stock' | 'service' | 'purchases' | 'control';
export interface CatalogEntry { key: string; group: Group; asOf: boolean; param: { key: 'days'; default: number; max: number } | null }
export interface ReportResult { key: string; group: Group; asOf: boolean; param: CatalogEntry['param']; range: { from: string; to: string }; days: number; columns: Col[]; rows: Record<string, unknown>[]; totals: Record<string, number> }

export const GROUPS: Group[] = ['sales', 'tax', 'staff', 'stock', 'service', 'purchases', 'control'];
export const useCatalog = () => useOutletQuery<CatalogEntry[]>(() => '/reports/catalog', { stale: 10 * 60_000 });

export const useReport = (key: () => string, range: () => { from: string; to: string } | null, days: () => number | undefined) => useQuery<ReportResult, Error>({
  queryKey: computed(() => ['o', outletId(), 'reports', key(), range()?.from, range()?.to, days()]),
  queryFn: () => get<ReportResult>(outletPath(`/reports/run/${key()}?from=${range()!.from}&to=${range()!.to}${days() ? `&days=${days()}` : ''}`)),
  enabled: computed(() => !!outletId() && !!range()), staleTime: 15_000,
});

/** Names come from the translation table (report titles, columns and a few values); a name nobody translated falls back to readable English. */
const humanize = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
export function tr(prefix: string, key: string): string {
  const k = `${prefix}.${key}` as Key, v = t(k);
  return v === k ? humanize(key) : v;
}
export const reportTitle = (key: string) => tr('rep.t', key);

const inr = (n: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(n);
const dateFmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const VALUE_KEYS: Record<string, string> = { method: 'pay', status: 'job.s' };

/** One cell as text. Missing values read "–" (never a made-up zero), and codes (cash, delivered, tax_invoice) read as words. */
export function cell(reportKey: string, col: Col, v: unknown): string {
  if (v === null || v === undefined || v === '') return '–';
  switch (col.kind) {
    case 'money': return formatMoney(Number(v));
    case 'qty': return inr(Number(v));
    case 'int': return String(v);
    case 'pct': return `${inr(Number(v))}%`;
    case 'date': return dateFmt(String(v));
    default: {
      const s = String(v);
      if (reportKey === 'channel-sales' && col.key === 'name') return tr('ch', s);
      if (VALUE_KEYS[col.key]) return tr(VALUE_KEYS[col.key]!, s);
      if (col.key === 'type' || col.key === 'kind') return tr('rep.v', s);
      return s;
    }
  }
}

/** The CSV needs the sign-in token, so it is fetched and saved from here rather than linked. */
export async function downloadCsv(key: string, range: { from: string; to: string }, days?: number): Promise<void> {
  const res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/v1${outletPath(`/reports/run/${key}?from=${range.from}&to=${range.to}${days ? `&days=${days}` : ''}&format=csv`)}`, { headers: { authorization: `Bearer ${session.accessToken}` } });
  if (!res.ok) throw new Error('csv');
  const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = `${key}-${range.from}_${range.to}.csv`; a.click(); URL.revokeObjectURL(a.href);
}
