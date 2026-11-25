/**
 * Tiny promise wrapper over IndexedDB (no dependency). Two stores: `kv` (cache snapshot, counters) and `outbox` (unsent writes).
 * Where IndexedDB is unavailable (some private windows, unit tests) it falls back to memory, so the app still runs, just without surviving a reload.
 */
export interface Store {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  /** Every record, ordered by key. */
  all<T>(): Promise<T[]>;
}

const DB = 'swifthisab-offline', VERSION = 1;
let opened: Promise<IDBDatabase | null> | undefined;

function open(): Promise<IDBDatabase | null> {
  opened ??= new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => { for (const s of ['kv', 'outbox']) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return opened;
}

const wrap = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export function createStore(name: 'kv' | 'outbox'): Store {
  const mem = new Map<string, unknown>();
  const tx = async (mode: IDBTransactionMode) => { const db = await open(); return db ? db.transaction(name, mode).objectStore(name) : null; };
  return {
    async get<T>(key: string) { const s = await tx('readonly'); return s ? (await wrap(s.get(key))) as T | undefined : (mem.get(key) as T | undefined); },
    async set(key, value) { const s = await tx('readwrite'); if (s) await wrap(s.put(value, key)); else mem.set(key, value); },
    async del(key) { const s = await tx('readwrite'); if (s) await wrap(s.delete(key)); else mem.delete(key); },
    async all<T>() {
      const s = await tx('readonly');
      if (!s) return [...mem.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v as T);
      return (await wrap(s.getAll())) as T[]; // IndexedDB returns records in key order
    },
  };
}

export const kv = createStore('kv');
export const outboxStore = createStore('outbox');

/** Ask the browser not to evict our data under storage pressure. Best effort: the answer is only informational. */
export async function requestPersistence(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
