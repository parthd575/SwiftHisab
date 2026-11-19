import { reactive } from 'vue';

export interface TipRow { label: string; value: string; color?: string; dashed?: boolean }
export const tip = reactive({ show: false, x: 0, y: 0, title: '', rows: [] as TipRow[] });

/** One tooltip for every chart. Values lead; names follow. Content is set via text nodes (labels are untrusted data). */
export function showTip(x: number, y: number, title: string, rows: TipRow[]) { Object.assign(tip, { show: true, x, y, title, rows }); }
export const hideTip = () => { tip.show = false; };
