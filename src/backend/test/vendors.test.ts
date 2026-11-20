import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, createStaff, registerTenant } from './helpers.ts';

after(closeApp);

test('vendors: managers manage them, cashiers can only look; archived vendors disappear', async () => {
  const t = await registerTenant();
  const cashier = await createStaff(t, 'cashier', 'K1');
  const o = `/outlets/${t.outletId}/vendors`;
  const made = await api('POST', o, { token: t.token, body: { name: 'Shah Dairy', phone: '9825011111', category: 'Dairy', gstin: '24ABCDE1234F1Z5' } });
  assert.equal(made.status, 201);
  assert.equal((await api('POST', o, { token: cashier, body: { name: 'X' } })).status, 403);
  assert.equal((await api('GET', o, { token: cashier })).json[0].name, 'Shah Dairy');
  assert.equal((await api('PATCH', `${o}/${made.json.id}`, { token: t.token, body: { phone: null, notes: 'Delivers 6am' } })).json.phone, null);
  assert.equal((await api('POST', o, { token: t.token, body: { name: 'Bad', phone: 'abc' } })).status, 400);
  assert.equal((await api('DELETE', `${o}/${made.json.id}`, { token: t.token })).status, 204);
  assert.equal((await api('GET', o, { token: t.token })).json.length, 0);
  assert.equal((await api('GET', `${o}/${made.json.id}`, { token: t.token })).status, 404);
});

test('stock received from a vendor is listed on that vendor with what was spent', async () => {
  const t = await registerTenant();
  const item = (await api('POST', `/outlets/${t.outletId}/items`, { token: t.token, body: { name: 'Milk', kind: 'product', unit: 'l', basePricePaise: 6000, gstRateBps: 0, hsnSac: '0401' } })).json;
  const v = (await api('POST', `/outlets/${t.outletId}/vendors`, { token: t.token, body: { name: 'Amul Agency' } })).json;
  const recv = (body: object) => api('POST', `/outlets/${t.outletId}/stock/movements`, { token: t.token, body: { itemId: item.id, ...body } });
  assert.equal((await recv({ kind: 'purchase', qty: 20, unitCostPaise: 5000, vendorId: v.id })).status, 201);
  assert.equal((await recv({ kind: 'adjust', qty: -1, vendorId: v.id })).status, 422);
  assert.equal((await recv({ kind: 'purchase', qty: 5, vendorId: '00000000-0000-4000-8000-000000000000' })).status, 404);
  const d = (await api('GET', `/outlets/${t.outletId}/vendors/${v.id}`, { token: t.token })).json;
  assert.equal(d.purchases.length, 1);
  assert.equal(d.purchases[0].itemName, 'Milk');
  assert.equal(d.spentPaise, 100000);
});
