import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Key } from '../../shared/i18n/index.ts';

export type PoStatus = 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';
export type PayMethodV = 'cash' | 'upi' | 'card' | 'bank' | 'other';

export interface PoRow {
  id: string; poNo: number; status: PoStatus; vendorId: string; vendorName: string; expectedOn: string | null; orderedAt: string | null; createdAt: string;
  lines: number; orderedPaise: number; receivedRatio: number; overdue: boolean;
}
export interface PoLine { id: string; itemId: string; name: string; unit: string; qty: number; unitCostPaise: number; receivedQty: number; remainingQty: number }
export interface PoReceipt { id: string; billNo: string | null; billDate: string | null; amountPaise: number; paidPaise: number; receivedAt: string; note: string | null; lines: { id: string; name: string; unit: string; qty: number; unitCostPaise: number }[] }
export interface PoDetail {
  id: string; poNo: number; status: PoStatus; vendorId: string; vendorName: string; vendorPhone: string | null; expectedOn: string | null; note: string | null;
  orderedAt: string | null; closedAt: string | null; createdAt: string; lines: PoLine[]; orderedPaise: number; receipts: PoReceipt[];
}
export interface VendorLedger {
  vendor: { id: string; name: string; phone: string | null; contactPerson: string | null }; balancePaise: number; billedPaise: number; paidPaise: number;
  bills: { id: string; billNo: string | null; billDate: string | null; amountPaise: number; paidPaise: number; duePaise: number; receivedAt: string; poId: string | null; poNo: number | null }[];
  payments: { id: string; amountPaise: number; method: PayMethodV; ref: string | null; note: string | null; paidAt: string; receiptId: string | null; billNo: string | null }[];
  orders: { id: string; poNo: number; status: PoStatus; expectedOn: string | null; createdAt: string; orderedPaise: number }[];
}

export const PO_STATUS: Record<PoStatus, { label: Key; tone: 'neutral' | 'info' | 'accent' | 'ok' | 'danger' }> = {
  draft: { label: 'po.s.draft', tone: 'neutral' }, ordered: { label: 'po.s.ordered', tone: 'info' }, partial: { label: 'po.s.partial', tone: 'accent' },
  received: { label: 'po.s.received', tone: 'ok' }, cancelled: { label: 'po.s.cancelled', tone: 'danger' },
};

export const usePurchaseOrders = (filters: () => { status?: string; vendorId?: string }) => useOutletQuery<PoRow[]>(() => {
  const f = filters(), p = new URLSearchParams();
  if (f.status) p.set('status', f.status);
  if (f.vendorId) p.set('vendorId', f.vendorId);
  const s = p.toString(); return `/purchase-orders${s ? `?${s}` : ''}`;
}, { keep: true, stale: 10_000 });
export const usePurchaseOrder = (id: () => string) => useOutletQuery<PoDetail>(() => `/purchase-orders/${id()}`, { stale: 5_000 });
export const useVendorLedger = (id: () => string) => useOutletQuery<VendorLedger>(() => `/vendors/${id()}/ledger`, { stale: 5_000 });

// Anything that touches orders, stock or what we owe refreshes together.
const refresh = () => [outletKey('purchase-orders'), outletKey('vendors'), outletKey('stock'), outletKey('items'), outletKey('menu'), outletKey('reports')];
const post = <T = unknown>(path: string, body?: object, key?: string) => api<T>('POST', outletPath(path), { body, key });

export interface PoLineInput { itemId: string; qty: number; unitCostPaise: number }
export const useSavePo = () => useAction((i: { id?: string; body: { vendorId?: string; expectedOn?: string | null; note?: string | null; place?: boolean; lines?: PoLineInput[] } }, key) =>
  i.id ? api<{ id: string }>('PATCH', outletPath(`/purchase-orders/${i.id}`), { body: i.body, key }) : api<{ id: string; poNo: number }>('POST', outletPath('/purchase-orders'), { body: i.body, key }), { invalidate: refresh });
export const usePoAction = (verb: 'place' | 'cancel' | 'close') => useAction((id: string, key) => post(`/purchase-orders/${id}/${verb}`, undefined, key), { invalidate: refresh });
export const useReceive = () => useAction((body: object, key) => post<{ id: string; poStatus: string | null }>('/purchase-receipts', body, key), { invalidate: refresh });
export const usePayVendor = () => useAction((i: { vendorId: string; body: object }, key) => post<{ id: string; balancePaise: number }>(`/vendors/${i.vendorId}/payments`, i.body, key), { invalidate: refresh });
