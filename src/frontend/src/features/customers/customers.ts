import { uuidv7 } from '@pos/shared';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Customer, LedgerEntry } from '../../shared/api/types.ts';

export type CustomerDetail = Customer & { ledger: LedgerEntry[]; address?: string | null };

/** One query serves the picker, the khata list and the pay screen; filtering and fuzzy matching happen on the device. */
export const useCustomers = () => useOutletQuery<Customer[]>(() => '/customers', { stale: 15_000 });
export const useCustomer = (id: () => string | null) => useOutletQuery<CustomerDetail>(() => `/customers/${id()}`, { enabled: () => !!id() });

const refresh = () => [outletKey('customers'), outletKey('orders')];
export const useCreateCustomer = () => {
  const act = useAction((b: { id: string; name: string; phone?: string }, key) =>
    api<Customer>('POST', outletPath('/customers'), { body: b, key }).then((r) => ('id' in r ? r : { id: b.id, name: b.name, phone: b.phone ?? null, gstin: null, notes: null, balancePaise: 0 })),
  {
    optimistic: (c, b) => {
      const k = outletKey('customers', '/customers');
      const prev = c.getQueryData<Customer[]>(k);
      if (prev) c.setQueryData<Customer[]>(k, [{ id: b.id, name: b.name, phone: b.phone ?? null, gstin: null, notes: null, balancePaise: 0 }, ...prev]);
      return () => c.setQueryData(k, prev);
    },
    invalidate: refresh,
  });
  return { ...act, mutate: (b: { name: string; phone?: string }, opts?: Parameters<typeof act.mutate>[1]) => act.mutate({ id: uuidv7(), ...b }, opts) };
};
export const useEditCustomer = (id: () => string) => useAction((b: object, key) => api<Customer>('PATCH', outletPath(`/customers/${id()}`), { body: b, key }), { invalidate: refresh });
export const useReceivePayment = (id: () => string) => useAction((b: { amountPaise: number; method: string; note?: string }, key) =>
  api<{ balancePaise: number }>('POST', outletPath(`/customers/${id()}/payments`), { body: b, key }), { invalidate: refresh });
export const useSetOrderCustomer = (orderId: () => string) => useAction((customerId: string | null, key) => api('PATCH', outletPath(`/orders/${orderId()}`), { body: { customerId }, key }), { invalidate: refresh });
