import type { CacheGroup } from './cache.ts';

/**
 * Which cached reads a successful write can make stale. One table, so adding a cached endpoint means adding its
 * group here (and the cache test) rather than remembering every place that writes.
 *
 * Tables (live status, running totals) and orders are deliberately not cached, so they have no rule.
 */
const OUT = '^/v1/outlets/[^/]+';
const RULES: { method?: string; path: RegExp; groups: CacheGroup[] }[] = [
  // menu, items, categories, modifiers, stations, floors
  { path: new RegExp(`${OUT}/(items|categories|modifier-groups|stations|floors)(/|$)`), groups: ['catalog'] },
  // stock levels are part of the menu and item lists: receiving, adjusting, and anything that sells or returns stock
  { path: new RegExp(`${OUT}/(stock|purchase-receipts)(/|$)`), groups: ['catalog'] },
  { path: new RegExp(`${OUT}/orders/[^/]+/(invoice|rediscount|reopen|cancel)$`), groups: ['catalog'] },
  { path: new RegExp(`${OUT}/invoices/[^/]+/credit-note$`), groups: ['catalog'] },
  // vendors, what we owe them, and the orders/receipts/payments that move it
  { path: new RegExp(`${OUT}/(vendors|purchase-orders|purchase-receipts)(/|$)`), groups: ['vendors'] },
  // outlet settings, and who may use which outlet
  { method: 'PATCH', path: new RegExp(`${OUT}$`), groups: ['outlet', 'me'] },
  { method: 'POST', path: /^\/v1\/outlets$/, groups: ['outlet', 'me'] },
  { path: /^\/v1\/users(\/|$)/, groups: ['me', 'outlet'] },
];

export function cacheGroupsFor(method: string, path: string): CacheGroup[] {
  const out = new Set<CacheGroup>();
  for (const r of RULES) if ((!r.method || r.method === method) && r.path.test(path)) for (const g of r.groups) out.add(g);
  return [...out];
}
