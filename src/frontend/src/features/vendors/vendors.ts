import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';

export interface Vendor { id: string; name: string; phone: string | null; contactPerson: string | null; category: string | null; gstin: string | null; payablePaise: number; openOrders: number }
export interface VendorDetail extends Vendor { address: string | null; notes: string | null; spentPaise: number; purchases: { id: string; itemName: string; unit: string; qty: number; unitCostPaise: number | null; createdAt: string }[] }

export const useVendors = () => useOutletQuery<Vendor[]>(() => '/vendors', { stale: 30_000 });
export const useVendor = (id: () => string | null) => useOutletQuery<VendorDetail>(() => `/vendors/${id()}`, { enabled: () => !!id() });

const refresh = () => [outletKey('vendors')];
export const useSaveVendor = () => useAction((i: { id?: string; body: object }, key) =>
  i.id ? api<Vendor>('PATCH', outletPath(`/vendors/${i.id}`), { body: i.body, key }) : api<Vendor>('POST', outletPath('/vendors'), { body: i.body, key }), { invalidate: refresh });
export const useRemoveVendor = () => useAction((id: string, key) => api('DELETE', outletPath(`/vendors/${id}`), { key }), { invalidate: refresh });

/** One-tap contact: a tel: link and a WhatsApp chat (10-digit Indian numbers get +91). */
export const telLink = (phone: string) => `tel:${phone}`;
export const waLink = (phone: string) => { const d = phone.replace(/\D/g, ''); return `https://wa.me/${d.length === 10 ? `91${d}` : d}`; };
