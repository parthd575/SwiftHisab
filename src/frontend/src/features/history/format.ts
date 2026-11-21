import { t, type Key } from '../../shared/i18n/index.ts';

export const dateTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const dateOnly = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const vehicleLine = (r: { regNo: string | null; make: string | null; model: string | null }) => [r.regNo, [r.make, r.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
export const methodLabel = (m: string) => t(`pay.${m}` as Key);
