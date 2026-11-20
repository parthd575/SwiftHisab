import { ClipboardCheck, ClipboardList, Search, ThumbsUp, Truck, Wrench, type LucideIcon } from 'lucide-vue-next';
import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import type { Job, JobStatus, Vehicle, VehicleDetail } from '../../shared/api/types.ts';
import type { Key } from '../../shared/i18n/index.ts';

/** The workshop flow, in order. One definition drives the board columns, the job's step buttons and the status chips. */
export const FLOW: { status: JobStatus; label: Key; icon: LucideIcon; tone: 'neutral' | 'info' | 'accent' | 'teal' | 'ok' }[] = [
  { status: 'received', label: 'job.s.received', icon: ClipboardList, tone: 'neutral' },
  { status: 'inspecting', label: 'job.s.inspecting', icon: Search, tone: 'info' },
  { status: 'estimate', label: 'job.s.estimate', icon: ClipboardCheck, tone: 'accent' },
  { status: 'approved', label: 'job.s.approved', icon: ThumbsUp, tone: 'info' },
  { status: 'in_progress', label: 'job.s.in_progress', icon: Wrench, tone: 'accent' },
  { status: 'ready', label: 'job.s.ready', icon: Truck, tone: 'ok' },
];
export const stepOf = (s: JobStatus) => FLOW.findIndex((f) => f.status === s);
export const metaOf = (s: JobStatus) => FLOW[stepOf(s)] ?? { status: s, label: `job.s.${s}` as Key, icon: ClipboardList, tone: 'neutral' as const };

export const useJobs = () => useOutletQuery<Job[]>(() => '/jobs', { live: 10_000 });
export const useJob = (id: () => string) => useOutletQuery<{ job: Job }>(() => `/jobs/${id()}`, { live: 10_000 });
export const useVehicles = () => useOutletQuery<Vehicle[]>(() => '/vehicles', { stale: 15_000 });
export const useVehicle = (id: () => string | null) => useOutletQuery<VehicleDetail>(() => `/vehicles/${id()}`, { enabled: () => !!id() });

const refresh = () => [outletKey('jobs'), outletKey('orders')];
export const useCreateVehicle = () => useAction((b: object, key) => api<Vehicle>('POST', outletPath('/vehicles'), { body: b, key }), { invalidate: () => [outletKey('vehicles'), outletKey('customers')] });
export const useCreateJob = () => useAction((b: object, key) => api<{ id: string }>('POST', outletPath('/jobs'), { body: b, key }), { invalidate: () => [...refresh(), outletKey('vehicles')] });
// The stage changes on screen at once (the server confirms in the background), so the step bar and button animate instead of waiting for a refetch.
export const useEditJob = (id: () => string) => useAction((b: object, key) => api('PATCH', outletPath(`/jobs/${id()}`), { body: b, key }), {
  optimistic: (qc, b) => {
    const status = (b as { status?: JobStatus }).status, k = outletKey('jobs', `/jobs/${id()}`), prev = qc.getQueryData<{ job: Job }>(k);
    if (status && prev) qc.setQueryData(k, { ...prev, job: { ...prev.job, status } });
    return () => qc.setQueryData(k, prev);
  },
  invalidate: refresh,
});
