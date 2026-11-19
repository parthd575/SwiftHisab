import { reactive } from 'vue';

export interface ToastItem { id: number; message: string; tone: 'ok' | 'error' | 'info'; action?: { label: string; run: () => void } }
export const toasts = reactive<ToastItem[]>([]);
let seq = 0;

export function toast(message: string, tone: ToastItem['tone'] = 'ok', action?: ToastItem['action']) {
  const item = { id: ++seq, message, tone, action };
  toasts.push(item);
  setTimeout(() => dismiss(item.id), action ? 6000 : 3500);
}
export function dismiss(id: number) {
  const i = toasts.findIndex((t) => t.id === id);
  if (i >= 0) toasts.splice(i, 1);
}
