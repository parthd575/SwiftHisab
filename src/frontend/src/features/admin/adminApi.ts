import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import type { BusinessType } from '@pos/shared';
import { api, get } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import type { Subscription } from '../../shared/api/types.ts';

/** One client business as the platform admin sees it. Subscription status/dates are worked out by the server. */
export interface AdminClient {
  id: string; slug: string; name: string; businessType: BusinessType; contactPhone: string | null; city: string | null; notes: string | null;
  createdAt: string; suspended: boolean; staffCount: number; outletCount: number; invoiceCount: number; lastLoginAt: string | null;
  ownerName: string | null; ownerEmail: string | null;
  stored: { plan: 'free' | 'pro'; status: 'trial' | 'active' | 'past_due' | 'cancelled'; endsAt: string };
  subscription: Subscription;
}
export interface Credentials { email: string; password: string }
export interface ActivityRow { id: string; action: string; detail: Record<string, unknown>; at: string }

export const useClients = () => useQuery<AdminClient[], Error>({ queryKey: ['admin', 'clients'], queryFn: () => get('/admin/clients'), staleTime: 10_000 });
export const useClient = (id: () => string) => useQuery<AdminClient, Error>({ queryKey: computed(() => ['admin', 'client', id()]), queryFn: () => get(`/admin/clients/${id()}`), staleTime: 5_000 });
export const useActivity = (id: () => string) => useQuery<ActivityRow[], Error>({ queryKey: computed(() => ['admin', 'activity', id()]), queryFn: () => get(`/admin/clients/${id()}/activity`) });

const refresh = () => [['admin']];
export const useCreateClient = () => useAction((body: object) => api<{ client: AdminClient; owner: Credentials }>('POST', '/admin/clients', { body }), { invalidate: refresh });
export const useEditClient = (id: () => string) => useAction((body: object) => api<AdminClient>('PATCH', `/admin/clients/${id()}`, { body }), { invalidate: refresh });
export const useResetOwner = (id: () => string) => useAction(() => api<Credentials>('POST', `/admin/clients/${id()}/reset-owner-password`), { invalidate: refresh });

export const useImpersonate = (id: () => string) => useAction((reason: string) => api<{ accessToken: string; expiresIn: number; client: { id: string; name: string } }>('POST', `/admin/clients/${id()}/impersonate`, { body: reason ? { reason } : {} }));

export const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
export const fmtDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Never');
