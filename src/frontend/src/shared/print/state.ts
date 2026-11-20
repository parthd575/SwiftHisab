import { reactive } from 'vue';
import type { InvoiceFull, Kot, Outlet } from '../api/types.ts';

/** A report already turned into text (names, money, dates), so the paper shows exactly what the screen shows. */
export interface PrintableReport { title: string; outlet: string; period: string; generated: string; columns: { label: string; right: boolean }[]; rows: string[][]; totals: string[] | null }

export type PrintJob =
  | { kind: 'bill'; invoice: InvoiceFull; outlet: Pick<Outlet, 'name' | 'logo' | 'phone' | 'address'>; tableName?: string | null; copy: number; watermark: string | null }
  | { kind: 'report'; report: PrintableReport }
  | { kind: 'kot'; kots: (Kot & { stationName?: string })[]; tableName?: string | null };
export const printState = reactive<{ job: PrintJob | null }>({ job: null });
