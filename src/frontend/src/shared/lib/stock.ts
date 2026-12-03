import { formatQty } from '@pos/shared';

/** Stock at a glance: one decimal, cut off rather than rounded up, so it never promises more than is there. Under 0.1 the exact amount shows, not "0". */
export const formatStock = (qty: number): string => formatQty(Math.abs(qty) < 0.1 ? qty : Math.trunc(Number((qty * 10).toFixed(3))) / 10);
