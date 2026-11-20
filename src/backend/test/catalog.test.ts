import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, createStaff, seedOutlet } from './helpers.ts';

after(closeApp);

test('floor map, stations and full menu payload', async () => {
  const s = await seedOutlet();
  const b = `/outlets/${s.outletId}`;
  const tables = await api('GET', `${b}/tables`, { token: s.token });
  assert.equal(tables.json.length, 3);
  assert.ok(tables.json.every((t: any) => t.status === 'vacant' && t.activeOrderId === null));
  const menu = await api('GET', `${b}/menu`, { token: s.token });
  assert.equal(menu.status, 200);
  assert.equal(menu.json.categories[0].items.length, 3);
  const pizza = menu.json.categories[0].items.find((i: any) => i.name === 'Margherita Pizza');
  assert.equal(pizza.modifierGroupIds.length, 2);
  const dietary = menu.json.modifierGroups.find((g: any) => g.kind === 'dietary');
  assert.equal(dietary.modifiers[0].names.gu, 'જૈન');
});

test('cross-outlet references are rejected', async () => {
  const s = await seedOutlet();
  const o2 = await api('POST', '/outlets', { token: s.token, body: { name: 'Other', invoicePrefix: 'Z' } });
  const cat2 = await api('POST', `/outlets/${o2.json.id}/categories`, { token: s.token, body: { name: 'Other cat' } });
  const r = await api('POST', `/outlets/${s.outletId}/items`, { token: s.token, body: { name: 'X', basePricePaise: 100, categoryId: cat2.json.id } });
  assert.equal(r.status, 422);
});

test('only managers can edit the menu, but any staff can 86 an item', async () => {
  const s = await seedOutlet();
  const captain = await createStaff(s, 'captain', 'C1');
  const b = `/outlets/${s.outletId}`;
  assert.equal((await api('POST', `${b}/categories`, { token: captain, body: { name: 'Nope' } })).status, 403);
  const off = await api('PATCH', `${b}/items/${s.coffeeId}/availability`, { token: captain, body: { isAvailable: false } });
  assert.equal(off.status, 200);
  assert.equal(off.json.isAvailable, false);
});

test('GST rate and HSN validation on items', async () => {
  const s = await seedOutlet();
  const r = await api('POST', `/outlets/${s.outletId}/items`, { token: s.token, body: { name: 'Bad', basePricePaise: 100, gstRateBps: 700 } });
  assert.equal(r.status, 400);
  const ok = await api('POST', `/outlets/${s.outletId}/items`, { token: s.token, body: { name: 'Packaged water', basePricePaise: 2000, gstRateBps: 1800, hsnSac: '2201' } });
  assert.equal(ok.status, 201);
});

test('archived items disappear from the menu', async () => {
  const s = await seedOutlet();
  const b = `/outlets/${s.outletId}`;
  assert.equal((await api('DELETE', `${b}/items/${s.coffeeId}`, { token: s.token })).status, 204);
  const menu = await api('GET', `${b}/menu`, { token: s.token });
  assert.equal(menu.json.categories[0].items.length, 2);
});

test('menu payload carries pinned favourites and the most-ordered dishes for Quick picks', async () => {
  const s = await seedOutlet();
  const base = `/outlets/${s.outletId}`;
  const pin = await api('PATCH', `${base}/items/${s.coffeeId}`, { token: s.token, body: { isFavourite: true } });
  assert.equal(pin.json.isFavourite, true);
  const order = (await api('POST', `${base}/orders`, { token: s.token, body: { tableId: s.tableIds[0] } })).json.id;
  await api('POST', `${base}/orders/${order}/items`, { token: s.token, body: { items: [{ menuItemId: s.paneerId, qty: 3 }] } });
  const menu = (await api('GET', `${base}/menu`, { token: s.token })).json;
  assert.equal(menu.popular[0], s.paneerId);
  const flat = [...menu.categories.flatMap((c: any) => c.items), ...menu.uncategorized];
  assert.equal(flat.find((i: any) => i.id === s.coffeeId).isFavourite, true);
});
