import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { Redis } from 'ioredis';
import { cacheEnabled, setCacheClientForTests } from '../lib/cache.ts';
import { cacheGroupsFor } from '../lib/cache-rules.ts';
import { api, closeApp, createStaff, getApp, makeAdmin, registerTenant, seedOutlet } from './helpers.ts';

after(closeApp);
const redis = cacheEnabled();
const get = async (token: string, url: string) => { const app = await getApp(); const r = await app.inject({ method: 'GET', url: `/v1${url}`, headers: { authorization: `Bearer ${token}` } }); return { status: r.statusCode, json: JSON.parse(r.body || 'null'), cache: r.headers['x-cache'] }; };

test('which writes drop which cached reads', () => {
  const o = '/v1/outlets/11111111-1111-1111-1111-111111111111';
  assert.deepEqual(cacheGroupsFor('POST', `${o}/items`), ['catalog']);
  assert.deepEqual(cacheGroupsFor('PATCH', `${o}/items/x`), ['catalog']);
  assert.deepEqual(cacheGroupsFor('POST', `${o}/stock/movements`), ['catalog']);
  assert.deepEqual(cacheGroupsFor('POST', `${o}/orders/abc/invoice`), ['catalog']);
  assert.deepEqual(cacheGroupsFor('POST', `${o}/invoices/abc/credit-note`), ['catalog']);
  assert.deepEqual(cacheGroupsFor('POST', `${o}/purchase-receipts`).sort(), ['catalog', 'vendors']);
  assert.deepEqual(cacheGroupsFor('POST', `${o}/vendors/abc/payments`), ['vendors']);
  assert.deepEqual(cacheGroupsFor('PATCH', o).sort(), ['me', 'outlet']);
  assert.deepEqual(cacheGroupsFor('PATCH', '/v1/users/abc').sort(), ['me', 'outlet']);
  assert.deepEqual(cacheGroupsFor('PATCH', `${o}/tables/t1/status`), [], 'live table status is never cached, so it invalidates nothing');
  assert.deepEqual(cacheGroupsFor('POST', `${o}/orders/abc/items`), []);
});

test('menu, items and lists are served from Redis and refreshed the moment something changes', { skip: !redis && 'REDIS_URL not set' }, async () => {
  const s = await seedOutlet();
  const O = `/outlets/${s.outletId}`;
  const first = await get(s.token, `${O}/menu`);
  assert.equal(first.status, 200); assert.equal(first.cache, 'MISS');
  assert.equal((await get(s.token, `${O}/menu`)).cache, 'HIT');
  assert.equal((await get(s.token, `${O}/items`)).cache, 'MISS'); assert.equal((await get(s.token, `${O}/items`)).cache, 'HIT');
  // a new item shows up at once, in the menu and the item list
  const made = await api('POST', `${O}/items`, { token: s.token, body: { name: 'Fresh Lime', basePricePaise: 6000 } });
  const menu = await get(s.token, `${O}/menu`);
  assert.equal(menu.cache, 'MISS');
  assert.ok([...menu.json.categories.flatMap((c: any) => c.items), ...menu.json.uncategorized].some((i: any) => i.name === 'Fresh Lime'));
  assert.ok((await get(s.token, `${O}/items`)).json.some((i: any) => i.id === made.json.id));
  // a price change is seen immediately
  await api('PATCH', `${O}/items/${made.json.id}`, { token: s.token, body: { basePricePaise: 7500 } });
  assert.equal((await get(s.token, `${O}/items`)).json.find((i: any) => i.id === made.json.id).basePricePaise, 7500);
  // receiving stock changes the stock shown in the menu
  await api('POST', `${O}/stock/movements`, { token: s.token, body: { itemId: made.json.id, kind: 'opening', qty: 9 } });
  const withStock = (await get(s.token, `${O}/menu`)).json.uncategorized.find((i: any) => i.id === made.json.id);
  assert.equal(withStock.stockQty, 9);
  // categories, floors, stations
  assert.equal((await get(s.token, `${O}/categories`)).cache, 'MISS'); assert.equal((await get(s.token, `${O}/categories`)).cache, 'HIT');
  await api('POST', `${O}/categories`, { token: s.token, body: { name: 'Drinks' } });
  assert.ok((await get(s.token, `${O}/categories`)).json.some((c: any) => c.name === 'Drinks'));
  await api('POST', `${O}/floors`, { token: s.token, body: { name: 'Garden' } }); await get(s.token, `${O}/floors`);
  await api('POST', `${O}/floors`, { token: s.token, body: { name: 'Roof' } });
  assert.equal((await get(s.token, `${O}/floors`)).json.length, 3);
  // a failed write does not throw the cache away
  assert.equal((await get(s.token, `${O}/stations`)).cache, 'MISS'); assert.equal((await get(s.token, `${O}/stations`)).cache, 'HIT');
  await api('POST', `${O}/items`, { token: s.token, body: { name: '', basePricePaise: 1 } });
  assert.equal((await get(s.token, `${O}/stations`)).cache, 'HIT');
  // live table state is never cached
  assert.equal((await get(s.token, `${O}/tables`)).cache, undefined);
});

test('settings, outlet access, /me and vendors stay correct through the cache', { skip: !redis && 'REDIS_URL not set' }, async () => {
  const s = await seedOutlet();
  const O = `/outlets/${s.outletId}`;
  const mgr = await createStaff(s, 'manager', 'M3');
  assert.equal((await get(mgr, O)).status, 200); assert.equal((await get(mgr, O)).status, 200);
  assert.equal((await get(s.token, O)).json.name.length > 0, true);
  await api('PATCH', O, { token: s.token, body: { name: 'Renamed Cafe' } });
  assert.equal((await get(s.token, O)).json.name, 'Renamed Cafe');
  assert.equal((await get(mgr, O)).json.name, 'Renamed Cafe', 'every user sees the new outlet record');
  assert.equal((await get(s.token, '/me')).json.outlets[0].name, 'Renamed Cafe');
  // taking an outlet away from a person takes effect on their very next request
  const staff = (await api('GET', '/users', { token: s.token })).json.find((u: any) => u.staffCode === 'M3');
  await api('PATCH', `/users/${staff.id}`, { token: s.token, body: { outletIds: [] } });
  assert.equal((await get(mgr, O)).status, 403);
  await api('PATCH', `/users/${staff.id}`, { token: s.token, body: { outletIds: [s.outletId] } });
  assert.equal((await get(mgr, O)).status, 200, 'and giving it back works at once too');
  // changing the business type shows up in /me
  assert.equal((await get(s.token, '/me')).json.businessType, 'restaurant');
  await api('PATCH', `/admin/clients/${s.tenantId}`, { token: (await makeAdmin()).token, body: { businessType: 'garage' } });
  assert.equal((await get(s.token, '/me')).json.businessType, 'garage');
  // vendors, with what is owed
  const v = (await api('POST', `${O}/vendors`, { token: s.token, body: { name: 'Anaj' } })).json;
  assert.equal((await get(s.token, `${O}/vendors`)).json.length, 1); assert.equal((await get(s.token, `${O}/vendors`)).cache, 'HIT');
  const item = (await api('POST', `${O}/items`, { token: s.token, body: { name: 'Rice', kind: 'part', unit: 'kg', basePricePaise: 9000, gstRateBps: 0, hsnSac: '1006' } })).json;
  await api('POST', `${O}/purchase-receipts`, { token: s.token, body: { vendorId: v.id, lines: [{ itemId: item.id, qty: 2, unitCostPaise: 5000 }] } });
  assert.equal((await get(s.token, `${O}/vendors`)).json[0].payablePaise, 10000, 'a receipt changes what is owed, immediately');
});

test('businesses never see each other\'s cached data', { skip: !redis && 'REDIS_URL not set' }, async () => {
  const a = await seedOutlet(), b = await seedOutlet();
  await get(a.token, `/outlets/${a.outletId}/menu`);
  const mine = (await get(a.token, `/outlets/${a.outletId}/menu`)).json.categories[0].items.map((i: any) => i.id);
  const theirs = (await get(b.token, `/outlets/${b.outletId}/menu`)).json.categories[0].items.map((i: any) => i.id);
  assert.equal(mine.some((id: string) => theirs.includes(id)), false);
  assert.equal((await get(b.token, `/outlets/${a.outletId}/menu`)).status, 404, 'a cached outlet is not reachable with another business\'s token');
});

test('if Redis is down or slow the app carries on from the database', async () => {
  const dead = new Redis('redis://127.0.0.1:1', { maxRetriesPerRequest: 0, enableOfflineQueue: false, retryStrategy: () => null, lazyConnect: true });
  dead.on('error', () => undefined);
  const live = (await import('../lib/cache.ts'));
  setCacheClientForTests(dead);
  try {
    const s = await seedOutlet();
    const O = `/outlets/${s.outletId}`;
    const r = await get(s.token, `${O}/menu`);
    assert.equal(r.status, 200); assert.ok(r.json.categories.length > 0);
    assert.equal((await get(s.token, O)).status, 200);
    assert.equal((await api('POST', `${O}/items`, { token: s.token, body: { name: 'Still works', basePricePaise: 100 } })).status, 201);
    assert.ok((await get(s.token, `${O}/items`)).json.some((i: any) => i.name === 'Still works'));
  } finally { setCacheClientForTests(null); dead.disconnect(); void live; }
});
