import { CircleDashed, Receipt, Sparkles, UtensilsCrossed } from 'lucide-vue-next';
import type { TableStatus } from '../../shared/api/types.ts';
import type { Key } from '../../shared/i18n/index.ts';

/** One lookup for how a table status looks everywhere: tone + icon + word (never colour alone). */
export const TABLE_STATUS = {
  vacant: { tone: 'neutral', icon: CircleDashed, label: 'status.vacant', edge: 'border-line' },
  occupied: { tone: 'accent', icon: UtensilsCrossed, label: 'status.occupied', edge: 'border-accent' },
  bill_printed: { tone: 'info', icon: Receipt, label: 'status.bill_printed', edge: 'border-info' },
  cleaning: { tone: 'teal', icon: Sparkles, label: 'status.cleaning', edge: 'border-teal' },
} as const satisfies Record<TableStatus, { tone: string; icon: unknown; label: Key; edge: string }>;

/** Minutes before a table's timer starts shouting. */
export const SLOW_MIN = 45;
