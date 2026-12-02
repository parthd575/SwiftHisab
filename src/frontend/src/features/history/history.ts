import { computed, reactive } from 'vue';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/vue-query';
import { get } from '../../shared/api/client.ts';
import { outletId } from '../../shared/lib/session.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { InvoiceFull, Order, Payment } from '../../shared/api/types.ts';
import type { Key } from '../../shared/i18n/index.ts';

export type InvoiceStatus = 'paid' | 'partial' | 'unpaid' | 'credited' | 'credit_note';
export type BillStatus = 'not_billed' | 'unpaid' | 'partial' | 'paid';

export interface InvoiceRow {
  id: string; orderId: string; number: string; documentType: string; issuedAt: string; totalPaise: number; paidPaise: number; status: InvoiceStatus; methods: string[]; channel: string;
  customerId: string | null; customerName: string | null; customerPhone: string | null; jobId: string | null; jobNo: number | null;
  vehicleId: string | null; regNo: string | null; make: string | null; model: string | null;
}
export interface JobRow {
  id: string; jobNo: number; status: string; orderId: string; orderStatus: string; odometerKm: number | null; complaint: string | null; promisedAt: string | null; createdAt: string; updatedAt: string;
  vehicleId: string; regNo: string; make: string | null; model: string | null; customerId: string | null; ownerName: string | null; ownerPhone: string | null;
  invoiceId: string | null; invoiceNumber: string | null; totalPaise: number | null; paidPaise: number; billStatus: BillStatus;
}
interface Page<R, S> { rows: R[]; nextCursor: string | null; summary: S }
export interface Related { id: string; number: string; documentType: string; totalPaise: number; issuedAt: string; originalInvoiceId: string | null; replacesInvoiceId: string | null; reason: string | null }

export interface InvoiceDetail {
  invoice: InvoiceFull & { orderId: string; originalInvoiceId: string | null; replacesInvoiceId: string | null; reason: string | null; pricesIncludeTax: boolean; taxablePaise: number };
  order: Order; related: Related[]; paidPaise: number; balancePaise: number | null; current: boolean;
  job: { id: string; jobNo: number; status: string; odometerKm: number | null; complaint: string | null; vehicleId: string; regNo: string; make: string | null; model: string | null } | null;
}
export interface JobDetail { job: JobRow; order: Order; invoices: Related[]; paidPaise: number; balancePaise: number | null }
export interface VehicleHistory {
  vehicle: { id: string; regNo: string; make: string | null; model: string | null; year: number | null; notes: string | null; customerId: string | null; ownerName: string | null; ownerPhone: string | null };
  jobs: JobRow[]; stats: { visits: number; spentPaise: number; averagePaise: number; firstVisit: string | null; lastVisit: string | null; lastOdometerKm: number | null };
}
export interface CustomerHistory {
  customer: { id: string; name: string; phone: string | null; balancePaise: number }; invoices: InvoiceRow[];
  vehicles: { id: string; regNo: string; make: string | null; model: string | null }[]; jobs: JobRow[];
  stats: { visits: number; spentPaise: number; averagePaise: number; lastVisit: string | null };
}

const qs = (f: Record<string, string | number | undefined | null>, cursor?: string) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, cursor })) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString(); return s ? `?${s}` : '';
};

/** A filtered, endless list: the first page loads at once, "Load more" appends the next. Changing a filter keeps the old rows on screen until the new ones arrive. */
function usePaged<R, S>(kind: 'invoices' | 'jobs', filters: () => Record<string, string | number | undefined | null>, enabled: () => boolean = () => true) {
  const q = useInfiniteQuery<Page<R, S>, Error, { pages: Page<R, S>[] }, unknown[], string | undefined>({
    queryKey: computed(() => outletKey('history', `${kind}${qs(filters())}`)),
    queryFn: ({ pageParam }) => get<Page<R, S>>(outletPath(`/history/${kind}${qs(filters(), pageParam)}`)),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
    enabled: computed(() => !!outletId() && enabled()),
  });
  const rows = computed(() => q.data.value?.pages.flatMap((p) => p.rows) ?? []);
  const summary = computed(() => q.data.value?.pages[0]?.summary);
  return { q, rows, summary };
}

export const useInvoiceHistory = (f: () => Record<string, string | number | undefined | null>) => usePaged<InvoiceRow, { bills: number; totalPaise: number }>('invoices', f);
export const useJobHistory = (f: () => Record<string, string | number | undefined | null>, enabled?: () => boolean) => usePaged<JobRow, { jobs: number; totalPaise: number }>('jobs', f, enabled);

export const useInvoiceDetail = (id: () => string) => useOutletQuery<InvoiceDetail>(() => `/history/invoices/${id()}`, { stale: 10_000 });
export const useJobDetail = (id: () => string) => useOutletQuery<JobDetail>(() => `/history/jobs/${id()}`, { stale: 10_000 });
export const useVehicleHistory = (id: () => string) => useOutletQuery<VehicleHistory>(() => `/history/vehicles/${id()}`, { stale: 10_000 });
export const useCustomerHistory = (id: () => string | null) => useOutletQuery<CustomerHistory>(() => `/history/customers/${id()}`, { stale: 10_000, enabled: () => !!id() });

export const INVOICE_STATUS: Record<InvoiceStatus, { label: Key; tone: 'ok' | 'accent' | 'danger' | 'neutral' | 'info' }> = {
  paid: { label: 'hist.s.paid', tone: 'ok' }, partial: { label: 'hist.s.partial', tone: 'accent' }, unpaid: { label: 'hist.s.unpaid', tone: 'danger' },
  credited: { label: 'hist.s.credited', tone: 'neutral' }, credit_note: { label: 'hist.s.creditNote', tone: 'info' },
};
export const BILL_STATUS: Record<BillStatus, { label: Key; tone: 'ok' | 'accent' | 'danger' | 'neutral' }> = {
  paid: { label: 'hist.s.paid', tone: 'ok' }, partial: { label: 'hist.s.partial', tone: 'accent' }, unpaid: { label: 'hist.s.unpaid', tone: 'danger' }, not_billed: { label: 'hist.s.notBilled', tone: 'neutral' },
};
export const isClosedJob = (status: string) => status === 'delivered' || status === 'cancelled';
export type { Payment };

/** Filter state lives here, not in the page, so it survives opening a bill and coming back. */
export const historyFilters = reactive({ q: '', status: '', method: '', credit: false, min: '', max: '', stage: '', bill: '' });
