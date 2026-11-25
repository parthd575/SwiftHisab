import { computed, reactive } from 'vue';
import { outboxStore } from './store.ts';

/** A write that could not reach the server. It keeps its Idempotency-Key, so replaying it after a lost reply can never apply it twice. */
export interface OutboxItem {
  seq: string; key: string; method: string; path: string; body?: unknown;
  /** When the user did it (device clock), kept so the server can later order and audit it. */
  occurredAt: number; attempts: number;
  status: 'pending' | 'failed'; error?: string;
}

export const outbox = reactive({ items: [] as OutboxItem[], ready: false });
export const pendingCount = computed(() => outbox.items.filter((i) => i.status === 'pending').length);
export const failedCount = computed(() => outbox.items.filter((i) => i.status === 'failed').length);

let last = 0;
const nextSeq = () => { last = Math.max(Date.now(), last + 1); return String(last).padStart(16, '0'); };
const plain = (i: OutboxItem): OutboxItem => JSON.parse(JSON.stringify(i));

export async function loadOutbox() {
  outbox.items = await outboxStore.all<OutboxItem>();
  const tail = outbox.items.at(-1)?.seq; if (tail) last = Math.max(last, Number(tail));
  outbox.ready = true;
}

export async function enqueue(w: Pick<OutboxItem, 'key' | 'method' | 'path' | 'body'>): Promise<OutboxItem> {
  if (outbox.items.some((i) => i.key === w.key)) return outbox.items.find((i) => i.key === w.key)!; // same tap twice: one record
  const item: OutboxItem = { ...w, seq: nextSeq(), occurredAt: Date.now(), attempts: 0, status: 'pending' };
  outbox.items.push(item);
  await outboxStore.set(item.seq, plain(item)); // durable before we tell the user it is saved
  return item;
}

export async function save(item: OutboxItem) { await outboxStore.set(item.seq, plain(item)); }
export async function remove(seq: string) {
  outbox.items = outbox.items.filter((i) => i.seq !== seq);
  await outboxStore.del(seq);
}
export async function retry(seq: string) {
  const i = outbox.items.find((x) => x.seq === seq); if (!i) return;
  i.status = 'pending'; i.error = undefined; await save(i);
}
