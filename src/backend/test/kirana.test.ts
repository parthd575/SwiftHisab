import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, createStaff, registerTenant, type Tenant } from './helpers.ts';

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

test('an empty counter bill is not an open order and is thrown away, without a trace, once it goes stale', async () => {
  const t = await registerTenant();
  const soap = await product(t, { name: 'Soap', basePricePaise: 3500, unit: 'pc' });
  const open = (id?: string) => api('POST', `/outlets/${t.outletId}/orders`, { token: t.token, body: { channel: 'counter', ...(id ? { id } : {}) } });
  const empty = (await open()).json.id as string;
  const used = await sale(t, [{ id: soap.id, qty: 1 }]);
  const close = async () => (await api('GET', `/outlets/${t.outletId}/reports/daily-close`, { token: t.token })).json;
  assert.equal((await close()).openOrders, 1, 'only the bill with items counts');
  assert.equal((await api('GET', `/outlets/${t.outletId}/orders`, { token: t.token })).json.length, 2, 'the sell screen still sees its own empty bill');

  // 31 minutes later (the runtime role cannot rewrite history; use the admin connection like the subscription tests do)
  const { default: pg } = await import('pg');
  const admin = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await admin.connect();
  await admin.query(`update orders set opened_at = now() - interval '31 minutes' where id = any($1)`, [[empty, used]]);
  const list = (await api('GET', `/outlets/${t.outletId}/orders`, { token: t.token })).json;
  assert.deepEqual(list.map((o: any) => o.id), [used], 'the stale empty bill is gone, the one with items stays');
  assert.equal((await api('GET', `/outlets/${t.outletId}/orders/${empty}`, { token: t.token })).status, 404);
  assert.equal((await admin.query('select count(*)::int as n from order_events where order_id = $1', [empty])).rows[0].n, 0, 'no event left behind');
  assert.ok((await admin.query('select count(*)::int as n from order_events where order_id = $1', [used])).rows[0].n > 0, 'real orders keep their history');
  // order events are still append-only for everyone else
  await assert.rejects(admin.query('delete from order_events where order_id = $1', [used]), /append-only/);
  await admin.end();
});

test('a bill whose items were all removed is not an open order either, and a stale one is closed as cancelled', async () => {
  const t = await registerTenant();
  const soap = await product(t, { name: 'Soap', basePricePaise: 3500, unit: 'pc' });
  const id = await sale(t, [{ id: soap.id, qty: 1 }]);
  const close = async () => (await api('GET', `/outlets/${t.outletId}/reports/daily-close`, { token: t.token })).json.openOrders;
  assert.equal(await close(), 1);
  const item = (await api('GET', `/outlets/${t.outletId}/orders/${id}`, { token: t.token })).json.items[0];
  assert.equal((await api('POST', `/outlets/${t.outletId}/orders/${id}/items/${item.id}/void`, { token: t.token, body: { reason: 'customer changed mind' } })).status, 200);
  assert.equal(await close(), 0, 'nothing left on it, so it is not counted');

  const { default: pg } = await import('pg');
  const admin = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await admin.connect();
  await admin.query(`update orders set opened_at = now() - interval '31 minutes' where id = $1`, [id]);
  await api('GET', `/outlets/${t.outletId}/orders`, { token: t.token });   // listing tidies up stale bills
  const row = (await admin.query('select status from orders where id = $1', [id])).rows[0];
  assert.equal(row.status, 'cancelled', 'it did have items once, so it is closed rather than deleted');
  await admin.end();
});

test('reopen an issued bill: admin or manager adds items, a new bill replaces it and part payments carry over', async () => {
  const t = await registerTenant();
  const rice = await product(t, { name: 'Rice', basePricePaise: 10000, unit: 'pc' });
  await api('POST', `/outlets/${t.outletId}/stock/movements`, { token: t.token, body: { itemId: rice.id, kind: 'purchase', qty: 10 } });
  const id = await sale(t, [{ id: rice.id, qty: 1 }]);
  const first = await invoice(t, id);
  assert.equal(first.status, 201);
  assert.equal((await pay(t, id, 'cash', 4000)).status, 201);                  // part-paid
  const before = await stock(t, rice.id);

  // A cashier may not reopen; a manager may, with no PIN.
  const cashier = await createStaff(t, 'cashier', 'C9');
  assert.equal((await api('POST', `/outlets/${t.outletId}/orders/${id}/reopen`, { token: cashier, body: {} })).status, 403);
  const manager = await createStaff(t, 'manager', 'M9');
  const re = await api('POST', `/outlets/${t.outletId}/orders/${id}/reopen`, { token: manager, body: {} });
  assert.equal(re.status, 200, JSON.stringify(re.json));
  assert.equal(re.json.status, 'open');
  assert.equal(await stock(t, rice.id), before + 1);                            // the credit note put the stock back
  // Retrying the reopen is harmless.
  assert.equal((await api('POST', `/outlets/${t.outletId}/orders/${id}/reopen`, { token: manager, body: {} })).status, 200);

  // A reopened order holding money cannot be cancelled outright.
  const cancel = await api('POST', `/outlets/${t.outletId}/orders/${id}/cancel`, { token: t.token, body: { reason: 'changed mind' } });
  assert.equal(cancel.status, 409);
  assert.equal(cancel.json.code, 'has_payments');

  // Add an item and charge again: a new number replaces the old bill; the earlier payment counts.
  assert.equal((await api('POST', `/outlets/${t.outletId}/orders/${id}/items`, { token: t.token, body: { items: [{ menuItemId: rice.id, qty: 1 }] } })).status, 201);
  const second = await invoice(t, id);
  assert.equal(second.status, 201, JSON.stringify(second.json));
  assert.notEqual(second.json.number, first.json.number);
  assert.equal(second.json.replacesInvoiceId, first.json.id);
  assert.equal(await stock(t, rice.id), before - 1);                            // both units are sold now
  const bill = (await api('GET', `/outlets/${t.outletId}/orders/${id}/bill`, { token: t.token })).json;
  assert.equal(bill.invoice.id, second.json.id);
  assert.equal(bill.balancePaise, second.json.totalPaise - 4000);
  assert.equal((await pay(t, id, 'cash', bill.balancePaise)).json.settled, true);

  // A fully paid bill stays closed.
  const settled = await api('POST', `/outlets/${t.outletId}/orders/${id}/reopen`, { token: t.token, body: {} });
  assert.equal(settled.status, 409);
});

test('reissue refuses a bill smaller than what was already paid, and settles one that is exactly covered', async () => {
  const t = await registerTenant();
  const tea = await product(t, { name: 'Tea', basePricePaise: 5000, unit: 'pc' });
  const oneUnit = async () => {                                                   // price of a single tea, as the bill computes it (tax, round-off)
    const o = await sale(t, [{ id: tea.id, qty: 1 }]); return (await invoice(t, o)).json.totalPaise as number;
  };
  const single = await oneUnit();
  // Two teas billed, part paid, reopened and cut to one: `paid` decides what happens.
  const cutToOne = async (paid: number) => {
    const id = await sale(t, [{ id: tea.id, qty: 2 }]);
    assert.equal((await invoice(t, id)).status, 201);
    assert.equal((await pay(t, id, 'cash', paid)).status, 201);
    assert.equal((await api('POST', `/outlets/${t.outletId}/orders/${id}/reopen`, { token: t.token, body: {} })).status, 200);
    const line = (await api('GET', `/outlets/${t.outletId}/orders/${id}`, { token: t.token })).json.items[0];
    assert.equal((await api('PATCH', `/outlets/${t.outletId}/orders/${id}/items/${line.id}`, { token: t.token, body: { qty: 1 } })).status, 200);
    return { id, res: await invoice(t, id) };
  };
  const over = await cutToOne(single + 100);
  assert.equal(over.res.status, 409);
  assert.equal(over.res.json.code, 'paid_exceeds_total');
  const exact = await cutToOne(single);
  assert.equal(exact.res.status, 201);
  assert.equal((await api('GET', `/outlets/${t.outletId}/orders/${exact.id}`, { token: t.token })).json.status, 'settled');
});

test('customer on an issued bill: linked without re-issue, printed on the re-issued bill, fixed once credit is given', async () => {
  const t = await registerTenant();
  const soap = await product(t, { name: 'Soap', basePricePaise: 3500, unit: 'pc' });
  const cust = (await api('POST', `/outlets/${t.outletId}/customers`, { token: t.token, body: { name: 'Ramesh', phone: '9876543210' } })).json;
  const id = await sale(t, [{ id: soap.id, qty: 1 }]);
  assert.equal((await invoice(t, id)).status, 201);
  const link = await api('PATCH', `/outlets/${t.outletId}/orders/${id}`, { token: t.token, body: { customerId: cust.id } });
  assert.equal(link.status, 200, JSON.stringify(link.json));
  // Guest count is still an open-order-only change.
  assert.equal((await api('PATCH', `/outlets/${t.outletId}/orders/${id}`, { token: t.token, body: { pax: 2 } })).status, 409);
  // Reopened and charged again: the new bill prints the linked customer.
  assert.equal((await api('POST', `/outlets/${t.outletId}/orders/${id}/reopen`, { token: t.token, body: {} })).status, 200);
  const again = await invoice(t, id);
  assert.deepEqual(again.json.customer, { name: 'Ramesh', phone: '9876543210' });
  // Once part of it is on the customer's credit, the customer is fixed.
  assert.equal((await pay(t, id, 'credit', 1000)).status, 201);
  const other = (await api('POST', `/outlets/${t.outletId}/customers`, { token: t.token, body: { name: 'Suresh' } })).json;
  const change = await api('PATCH', `/outlets/${t.outletId}/orders/${id}`, { token: t.token, body: { customerId: other.id } });
  assert.equal(change.status, 409);
  assert.equal(change.json.code, 'credit_given');
});
