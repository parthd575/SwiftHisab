import { CircleDashed, Receipt, Sparkles, UtensilsCrossed } from 'lucide-vue-next';
import type { TableStatus } from '../../shared/api/types.ts';
import type { Key } from '../../shared/i18n/index.ts';

/** One lookup for how a table status looks everywhere: tone + icon + word (never colour alone). */
export const TABLE_STATUS = {
  vacant: { tone: 'neutral', icon: CircleDashed, label: 'status.vacant', edge: 'border-transparent', tint: '', text: 'text-ink-2' },
  occupied: { tone: 'accent', icon: UtensilsCrossed, label: 'status.occupied', edge: 'border-accent-strong', tint: 'lit tone-accent', text: 'text-accent-strong' },
  bill_printed: { tone: 'info', icon: Receipt, label: 'status.bill_printed', edge: 'border-info', tint: 'lit tone-sky', text: 'text-info' },
  cleaning: { tone: 'teal', icon: Sparkles, label: 'status.cleaning', edge: 'border-teal', tint: 'lit tone-teal', text: 'text-teal' },
} as const satisfies Record<TableStatus, { tone: string; icon: unknown; label: Key; edge: string; tint: string; text: string }>;

/** Minutes before a table's timer starts shouting. */
/** A floor counts as a garden (outdoor seating) by its name; the table cards then get a leafy backdrop. */
export const isGarden = (floorName: string | undefined) => !!floorName && /garden|outdoor|lawn|patio|terrace|ગાર્ડન|બગીચ|गार्डन|बगीचा|बगिया/i.test(floorName);

export const SLOW_MIN = 45;
