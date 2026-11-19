import { reactive } from 'vue';
import type { InvoiceFull, Kot, Outlet } from '../api/types.ts';

export type PrintJob =
  | { kind: 'bill'; invoice: InvoiceFull; outlet: Pick<Outlet, 'name' | 'logo' | 'phone' | 'address'>; tableName?: string | null; copy: number; watermark: string | null }
  | { kind: 'kot'; kots: (Kot & { stationName?: string })[]; tableName?: string | null };
export const printState = reactive<{ job: PrintJob | null }>({ job: null });
