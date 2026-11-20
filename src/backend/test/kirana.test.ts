import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, registerTenant, type Tenant } from './helpers.ts';

after(closeApp);

const product = async (t: Tenant, body: Record<string, unknown>) => {
  const r = await api('POST', `/outlets/${t.outletId}/items`, { token: t.token, body: { kind: 'product', gstRateBps: 500, hsnSac: '1006', ...body } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json;
};
const sale = async (t: Tenant, lines: { id: string; qty: number }[], customerId?: string) => {
  const o = await api('POST', `/outlets/${t.outletId}/orders`, { token: t.token, body: { channel: 'counter', ...(customerId ? { customerId } : {}) } });
  assert.equal(o.status, 201, JSON.stringify(o.json));
  const add = await api('POST', `/outlets/${t.outletId}/orders/${o.json.id}/items`, { token: t.token, body: { items: lines.map((l) => ({ menuItemId: l.id, qty: l.qty })) } });
  assert.equal(add.status, 201, JSON.stringify(add.json));
  return o.json.id as string;
};
const invoice = (t: Tenant, orderId: string) => api('POST', `/outlets/${t.outletId}/orders/${orderId}/invoice`, { token: t.token, body: {} });
const pay = (t: Tenant, orderId: string, method: string, amountPaise: number) => api('POST', `/outlets/${t.outletId}/orders/${orderId}/payments`, { token: t.token, body: { method, amountPaise } });
const stock = async (t: Tenant, itemId: string) => (await api('GET', `/outlets/${t.outletId}/stock`, { token: t.token })).json.find((s: any) => s.id === itemId)?.stockQty;

test('fractional quantity: 0.25 kg of rice is priced to the paisa; counted units must be whole', async () => {
  const t = await registerTenant();
  const rice = await product(t, { name: 'Basmati Rice', basePricePaise: 9000, unit: 'kg' });
  const soap = await product(t, { name: 'Soap', basePricePaise: 3500, unit: 'pc' });
  const id = await sale(t, [{ id: rice.id, qty: 0.25 }, { id: soap.id, qty: 2 }]);
  const d = (await api('GET', `/outlets/${t.outletId}/orders/${id}`, { token: t.token })).json;
  assert.equal(d.items.find((i: any) => i.name === 'Basmati Rice').qty, 0.25);
  assert.equal(d.items.find((i: any) => i.name === 'Basmati Rice').unit, 'kg');
  assert.equal(d.estimate.grossPaise, 2250 + 7000);           // 0.25 x 90.00 + 2 x 35.00
  const bad = await api('POST', `/outlets/${t.outletId}/orders/${id}/items`, { token: t.token, body: { items: [{ menuItemId: soap.id, qty: 1.5 }] } });
  assert.equal(bad.status, 422);
  assert.equal(bad.json.code, 'invalid_quantity');
  const odd = await api('POST', `/outlets/${t.outletId}/orders/${id}/items`, { token: t.token, body: { items: [{ menuItemId: rice.id, qty: 0.3333 }] } });
  assert.equal(odd.status, 422);
  const inv = await invoice(t, id);
  assert.equal(inv.status, 201);
  assert.equal(inv.json.lines.find((l: any) => l.name === 'Basmati Rice').qty, 0.25);
});

test('stock: receiving adds, invoicing deducts, a credit note puts it back, negative is allowed', async () => {
  const t = await registerTenant();
  const sugar = await product(t, { name: 'Sugar', basePricePaise: 4500, unit: 'kg' });
  assert.equal(await stock(t, sugar.id), undefined); // not tracked yet
  const recv = await api('POST', `/outlets/${t.outletId}/stock/movements`, { token: t.token, body: { itemId: sugar.id, kind: 'purchase', qty: 10, unitCostPaise: 3800 } });
  assert.equal(recv.status, 201);
  assert.equal(recv.json.stockQty, 10);
  assert.equal(await stock(t, sugar.id), 10);

  const id = await sale(t, [{ id: sugar.id, qty: 2.5 }]);
  const inv = await invoice(t, id);
  assert.equal(await stock(t, sugar.id), 7.5);
  const cn = await api('POST', `/outlets/${t.outletId}/invoices/${inv.json.id}/credit-note`, { token: t.token, body: { reason: 'wrong item' } });
  assert.equal(cn.status, 201);
  assert.equal(await stock(t, sugar.id), 10);

  const big = await sale(t, [{ id: sugar.id, qty: 12 }]);
  await invoice(t, big);
  assert.equal(await stock(t, sugar.id), -2); // oversold: allowed, shown as negative
  const low = await api('GET', `/outlets/${t.outletId}/stock?low=true`, { token: t.token });
  assert.ok(low.json.some((s: any) => s.id === sugar.id));
  const hist = await api('GET', `/outlets/${t.outletId}/items/${sugar.id}/movements`, { token: t.token });
  assert.deepEqual(hist.json.map((m: any) => m.kind).sort(), ['purchase', 'return', 'sale', 'sale']);
  assert.equal((await api('POST', `/outlets/${t.outletId}/stock/movements`, { token: t.token, body: { itemId: sugar.id, kind: 'purchase', qty: -1 } })).status, 422);
});

test('barcode is unique within a shop', async () => {
  const t = await registerTenant();
  await product(t, { name: 'Parle-G', basePricePaise: 1000, barcode: '8901719101234' });
  const dup = await api('POST', `/outlets/${t.outletId}/items`, { token: t.token, body: { name: 'Other', basePricePaise: 500, barcode: '8901719101234' } });
  assert.equal(dup.status, 409);
});

test('khata: credit needs a customer, adds to what they owe, payments reduce it, overpaying is refused, a credit note reverses it', async () => {
  const t = await registerTenant();
  const dal = await product(t, { name: 'Toor Dal', basePricePaise: 16000, unit: 'kg' });
  const c = (await api('POST', `/outlets/${t.outletId}/customers`, { token: t.token, body: { name: 'Meena Ben', phone: '9876500001' } })).json;
  assert.equal(c.balancePaise, 0);
  assert.equal((await api('POST', `/outlets/${t.outletId}/customers`, { token: t.token, body: { name: 'Dup', phone: '9876500001' } })).status, 409);

  const anon = await sale(t, [{ id: dal.id, qty: 1 }]);
  const invA = await invoice(t, anon);
  assert.equal(invA.json.totalPaise, 16800);
  const noCust = await pay(t, anon, 'credit', 16800);
  assert.equal(noCust.status, 422);
  assert.equal(noCust.json.code, 'customer_required');

  const id = await sale(t, [{ id: dal.id, qty: 2 }], c.id);
  const inv = await invoice(t, id);
  const total = inv.json.totalPaise as number;
  const cash = 10000;
  assert.equal((await pay(t, id, 'cash', cash)).status, 201);
  const onCredit = await pay(t, id, 'credit', total - cash);
  assert.equal(onCredit.status, 201);
  assert.equal(onCredit.json.settled, true);
  const owed = (await api('GET', `/outlets/${t.outletId}/customers/${c.id}`, { token: t.token })).json;
  assert.equal(owed.balancePaise, total - cash);
  assert.equal(owed.ledger[0].kind, 'sale_credit');

  const part = await api('POST', `/outlets/${t.outletId}/customers/${c.id}/payments`, { token: t.token, body: { amountPaise: 5000, method: 'upi' } });
  assert.equal(part.json.balancePaise, total - cash - 5000);
  assert.equal((await api('POST', `/outlets/${t.outletId}/customers/${c.id}/payments`, { token: t.token, body: { amountPaise: 999999, method: 'cash' } })).status, 422);
  const owing = await api('GET', `/outlets/${t.outletId}/customers?owing=true`, { token: t.token });
  assert.deepEqual(owing.json.map((x: any) => x.id), [c.id]);

  // Cancelling the sale (credit note) removes what was put on credit, not what they separately paid back.
  const cn = await api('POST', `/outlets/${t.outletId}/invoices/${inv.json.id}/credit-note`, { token: t.token, body: { reason: 'returned goods' } });
  assert.equal(cn.status, 201);
  const after = (await api('GET', `/outlets/${t.outletId}/customers/${c.id}`, { token: t.token })).json;
  assert.equal(after.balancePaise, -5000); // the 5000 they paid is now an advance to refund
});

test('a counter sale needs no table and no kitchen: item then invoice then cash settles it', async () => {
  const t = await registerTenant();
  const p = await product(t, { name: 'Biscuit', basePricePaise: 1000 });
  const id = await sale(t, [{ id: p.id, qty: 3 }]);
  const inv = await invoice(t, id);
  assert.equal(inv.status, 201);
  const paid = await pay(t, id, 'cash', inv.json.totalPaise);
  assert.equal(paid.json.settled, true);
});
