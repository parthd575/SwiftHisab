import { Redis } from 'ioredis';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config.ts';

/**
 * Read-through cache for responses that change rarely (menu, items, categories, settings, vendors...).
 *
 * - Redis is optional. With no REDIS_URL, or if Redis is down or slow, every call simply runs the real query: the cache can
 *   make the app faster but can never make it wrong or unavailable.
 * - Invalidation is by generation: each (tenant, group) has a counter, and cached values are stored under the current
 *   counter. Bumping it makes every older value unreachable at once (no key scanning), and old values expire by TTL.
 * - Keys always start with the tenant, so one business can never be served another's data.
 */
export type CacheGroup = 'catalog' | 'outlet' | 'vendors' | 'me' | 'sub';

const log = (m: string, e?: unknown) => { if (config.env !== 'test') console.warn(`[cache] ${m}`, e instanceof Error ? e.message : ''); };

let client: Redis | null = null;
let owned: Redis | null = null;   // the connection this module opened (a test may swap `client` for another)
let warned = false;
function connect(): Redis | null {
  if (!config.redisUrl) return null;
  client ??= owned = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 1, enableOfflineQueue: false, connectTimeout: 1000, commandTimeout: 250,
    retryStrategy: (n) => Math.min(n * 500, 5000),
  });
  client.on('error', (e) => { if (!warned) { warned = true; log('Redis unavailable, serving from the database', e); } });
  client.on('ready', () => { warned = false; });
  return client;
}
connect();

export const cacheEnabled = () => !!client;
const gKey = (tenantId: string, group: CacheGroup) => `g:${tenantId}:${group}`;

export interface Cached<T> { value: T; hit: boolean }

/** Return the cached value for (tenant, group, variant) or run `load`, remember its result for `ttl` seconds, and return it. */
export async function cached<T>(tenantId: string, group: CacheGroup, variant: string, ttl: number, load: () => Promise<T>): Promise<Cached<T>> {
  const c = client;
  let key: string | null = null;
  if (c) {
    try {
      const gen = (await c.get(gKey(tenantId, group))) ?? '0';
      key = `c:${tenantId}:${group}:${gen}:${variant}`;
      const raw = await c.get(key);
      if (raw !== null) return { value: JSON.parse(raw) as T, hit: true };
    } catch { key = null; }
  }
  const value = await load();
  if (c && key) c.set(key, JSON.stringify(value), 'EX', ttl).catch(() => undefined);   // a failed write only costs a later miss
  return { value, hit: false };
}

/** Same as `cached`, and tells the caller (and tests) whether it was a hit via the X-Cache header. */
export async function cachedReply<T>(req: FastifyRequest, reply: FastifyReply, group: CacheGroup, variant: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const r = await cached(req.auth.tenantId, group, variant, ttl, load);
  if (cacheEnabled()) reply.header('x-cache', r.hit ? 'HIT' : 'MISS');
  return r.value;
}

/** Something these groups depend on has changed: every value cached before now stops being served. */
export async function invalidate(tenantId: string, ...groups: CacheGroup[]): Promise<void> {
  const c = client;
  if (!c || !groups.length) return;
  try { await Promise.all(groups.map((g) => c.incr(gKey(tenantId, g)))); }
  catch (e) { log('could not invalidate; cached values will expire on their own', e); }
}

export async function closeCache(): Promise<void> {
  const c = owned; client = null; owned = null;
  if (c) await c.quit().catch(() => c.disconnect());
}

/** Test hook: point the cache at another client (or none) to prove the fallback path. */
export function setCacheClientForTests(c: Redis | null): void { client = c ?? owned; }
