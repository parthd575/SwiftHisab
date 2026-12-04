import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, makeAdmin, registerTenant, seedOutlet, type Tenant } from './helpers.ts';

after(closeApp);

const run = async (t: Tenant, key: string, q = '') => {
  const r = await api('GET', `/outlets/${t.outletId}/reports/run/${key}${q ? `?${q}` : ''}`, { token: t.token });
  assert.equal(r.status, 200, `${key}: ${JSON.stringify(r.json)}`);
  return r.json;
};
const catalog = async (t: Tenant) => (await api('GET', `/outlets/${t.outletId}/reports/catalog`, { token: t.token })).json as { key: string; asOf: boolean }[];
const setType = async (t: Tenant, businessType: string) => {
  const admin = await makeAdmin();
  assert.equal((await api('PATCH', `/admin/clients/${t.tenantId}`, { token: admin.token, body: { businessType } })).status, 200);
};
/** Every report must run and return exactly the columns it declares, on a business with real sales. */
const day = (n: number) => new Date(Date.now() + 19_800_000 + n * 86_400_000).toISOString().slice(0, 10);
const range = `from=${day(-30)}&to=${day(1)}`;
async function smoke(t: Tenant) {
  const keys = await catalog(t);
  assert.ok(keys.length >= 12);
  for (const { key } of keys) {
    const r = await run(t, key, range);
    for (const row of r.rows) for (const c of r.columns) assert.ok(c.key in row, `${key}: row is missing "${c.key}"`);
    const csv = await api('GET', `/outlets/${t.outletId}/reports/run/${key}?${range}&format=csv`, { token: t.token });
    assert.equal(csv.status, 200, `${key} csv`);
  }
  return keys.map((k) => k.key);
}

test('restaurant reports: sales, items, tax and payments agree with the bills; every report runs', async () => {
  const s = await seedOutlet();
  const order = (await api('POST', `/outlets/${s.outletId}/orders`, { token: s.token, body: { tableId: s.tableIds[0], pax: 2 } })).json;
  await api('POST', `/outlets/${s.outletId}/orders/${order.id}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 2 }, { menuItemId: s.paneerId, qty: 1 }] } });
  await api('POST', `/outlets/${s.outletId}/orders/${order.id}/kots`, { token: s.token, body: {} });
  const inv = (await api('POST', `/outlets/${s.outletId}/orders/${order.id}/invoice`, { token: s.token, body: { discount: { type: 'percent', bps: 1000 } } })).json;
  await api('POST', `/outlets/${s.outletId}/orders/${order.id}/payments`, { token: s.token, body: { method: 'cash', amountPaise: inv.totalPaise } });

  const sales = await run(s, 'sales-summary');
  assert.equal(sales.totals.total, inv.totalPaise);
  assert.equal(sales.totals.bills, 1);
  assert.equal(sales.totals.discount, inv.discountPaise);
  const items = await run(s, 'item-sales');
  assert.deepEqual(items.rows.map((r: any) => r.name).sort(), ['Cold Coffee', 'Paneer Tikka']);
  assert.equal(items.totals.total + 0, items.rows.reduce((a: number, r: any) => a + r.total, 0));
  const pay = await run(s, 'payments');
  assert.equal(pay.rows[0].method, 'cash');
  assert.equal(pay.totals.net, inv.totalPaise);
  const tax = await run(s, 'tax-summary');
  assert.ok(Math.abs(tax.totals.tax - (inv.cgstPaise + inv.sgstPaise)) <= 2, 'GST-by-rate matches the invoice up to rounding');
  assert.equal((await run(s, 'table-performance')).rows[0].covers, 2);
  assert.equal((await run(s, 'discounts')).rows.length, 1);
  assert.equal((await run(s, 'invoice-register')).rows[0].number, inv.number);
  // a credit note takes the sale back out
  await api('POST', `/outlets/${s.outletId}/invoices/${inv.id}/credit-note`, { token: s.token, body: { reason: 'test return' } });
  const after = await run(s, 'sales-summary');
  assert.equal(after.totals.total, 0);
  assert.equal(after.totals.tax, 0);
  const register = await run(s, 'invoice-register');
  assert.equal(register.rows.find((r: any) => r.type === 'credit_note').tax, -(inv.cgstPaise + inv.sgstPaise));
  assert.equal(register.totals.tax, 0);
  assert.equal((await run(s, 'cancellations')).rows.length, 1);
  assert.equal((await run(s, 'item-sales')).rows.length, 0);
  await smoke(s);
  // other types' reports are not available
  assert.equal((await api('GET', `/outlets/${s.outletId}/reports/run/khata-dues`, { token: s.token })).status, 404);
});

test('kirana reports: profit uses the buying price, stock value, reorder list with vendor, khata dues', async () => {
  const t = await registerTenant();
  await setType(t, 'kirana');
  const O = `/outlets/${t.outletId}`;
  const rice = (await api('POST', `${O}/items`, { token: t.token, body: { name: 'Rice', kind: 'product', unit: 'kg', basePricePaise: 9000, gstRateBps: 0, hsnSac: '1006', purchasePricePaise: 7000, trackStock: true, reorderLevel: 5 } })).json;
  const salt = (await api('POST', `${O}/items`, { token: t.token, body: { name: 'Salt', kind: 'product', unit: 'pc', basePricePaise: 2000, gstRateBps: 0, hsnSac: '2501' } })).json;
  const vendor = (await api('POST', `${O}/vendors`, { token: t.token, body: { name: 'Anaj Traders' } })).json;
  await api('POST', `${O}/stock/movements`, { token: t.token, body: { itemId: rice.id, kind: 'purchase', qty: 10, unitCostPaise: 7000, vendorId: vendor.id } });
  await api('POST', `${O}/stock/movements`, { token: t.token, body: { itemId: salt.id, kind: 'opening', qty: 2 } });
  const cust = (await api('POST', `${O}/customers`, { token: t.token, body: { name: 'Meena Ben', phone: '9876500001' } })).json;
  const o = (await api('POST', `${O}/orders`, { token: t.token, body: { channel: 'counter', customerId: cust.id } })).json;
  await api('POST', `${O}/orders/${o.id}/items`, { token: t.token, body: { items: [{ menuItemId: rice.id, qty: 6 }, { menuItemId: salt.id, qty: 2 }] } });
  const inv = (await api('POST', `${O}/orders/${o.id}/invoice`, { token: t.token, body: {} })).json;
  await api('POST', `${O}/orders/${o.id}/payments`, { token: t.token, body: { method: 'credit', amountPaise: inv.totalPaise } });

  const profit = (await run(t, 'item-profit')).rows;
  const r = profit.find((x: any) => x.name === 'Rice');
  assert.equal(r.revenue, 54000); assert.equal(r.cost, 42000); assert.equal(r.profit, 12000);
  assert.equal(profit.find((x: any) => x.name === 'Salt').profit, null, 'no buying price, so no profit is guessed');
  const stock = await run(t, 'stock-summary');
  assert.equal(stock.rows[0].qty, 4);
  assert.equal(stock.rows[0].costValue, 28000);
  const reorder = (await run(t, 'reorder-list')).rows;
  const rr = reorder.find((x: any) => x.name === 'Rice');
  assert.equal(rr.vendor, 'Anaj Traders'); assert.equal(rr.lastCost, 7000);
  const dues = (await run(t, 'khata-dues')).rows;
  assert.equal(dues[0].name, 'Meena Ben'); assert.equal(dues[0].balance, inv.totalPaise);
  assert.equal((await run(t, 'customer-sales')).rows[0].name, 'Meena Ben');
  assert.equal((await run(t, 'purchases-by-vendor')).rows[0].spent, 70000);
  assert.equal((await run(t, 'slow-movers', 'days=30')).rows.length, 0);
  await smoke(t);
});

test('garage reports: labour vs parts margin, parts usage, open jobs and service due', async () => {
  const t = await registerTenant();
  await setType(t, 'garage');
  const O = `/outlets/${t.outletId}`;
  const mk = async (b: object) => (await api('POST', `${O}/items`, { token: t.token, body: { gstRateBps: 1800, ...b } })).json;
  const labour = await mk({ name: 'General service', kind: 'service', unit: 'pc', basePricePaise: 100000, hsnSac: '9987' });
  const filter = await mk({ name: 'Oil filter', kind: 'part', unit: 'pc', basePricePaise: 30000, hsnSac: '8421', purchasePricePaise: 20000, trackStock: true });
  await api('POST', `${O}/stock/movements`, { token: t.token, body: { itemId: filter.id, kind: 'opening', qty: 5 } });
  const veh = (await api('POST', `${O}/vehicles`, { token: t.token, body: { regNo: 'GJ01AB1234', owner: { name: 'Kiran', phone: '9825012345' } } })).json;
  const job = (await api('POST', `${O}/jobs`, { token: t.token, body: { vehicleId: veh.id, odometerKm: 50000 } })).json;
  const open = (await run(t, 'open-jobs')).rows;
  assert.equal(open.length, 1); assert.equal(open[0].vehicle, 'GJ01AB1234'); assert.equal(open[0].status, 'received');
  const orderId = (await api('GET', `${O}/jobs/${job.id}`, { token: t.token })).json.job.orderId;
  await api('POST', `${O}/orders/${orderId}/items`, { token: t.token, body: { items: [{ menuItemId: labour.id, qty: 1 }, { menuItemId: filter.id, qty: 2 }] } });
  const inv = (await api('POST', `${O}/orders/${orderId}/invoice`, { token: t.token, body: {} })).json;
  await api('POST', `${O}/orders/${orderId}/payments`, { token: t.token, body: { method: 'upi', amountPaise: inv.totalPaise } });

  const mix = (await run(t, 'revenue-mix')).rows;
  assert.equal(mix.find((x: any) => x.kind === 'Labour').revenue, 100000);
  const parts = mix.find((x: any) => x.kind === 'Parts');
  assert.equal(parts.revenue, 60000); assert.equal(parts.cost, 40000); assert.equal(parts.margin, 20000);
  const usage = (await run(t, 'parts-usage')).rows[0];
  assert.equal(usage.qty, 2); assert.equal(usage.margin, 20000); assert.equal(usage.inStock, 3);
  assert.equal((await run(t, 'service-sales')).rows[0].name, 'General service');
  const jobs = (await run(t, 'jobs-list')).rows;
  assert.equal(jobs[0].status, 'delivered'); assert.equal(jobs[0].total, inv.totalPaise);
  assert.equal((await run(t, 'open-jobs')).rows.length, 0);
  assert.equal((await run(t, 'service-due', 'days=30')).rows.length, 0, 'serviced today, not due');
  const due = (await run(t, 'service-due', 'days=1')).rows;
  assert.equal(due.length, 0); // 0 days since: still below the threshold of 1
  await smoke(t);
});

test('reports need a manager and a sane date range', async () => {
  const t = await registerTenant();
  const cashier = (await import('./helpers.ts')).createStaff;
  const tok = await cashier(t, 'cashier', 'K9');
  assert.equal((await api('GET', `/outlets/${t.outletId}/reports/catalog`, { token: tok })).status, 403);
  assert.equal((await api('GET', `/outlets/${t.outletId}/reports/run/sales-summary?from=2020-01-01&to=2023-01-01`, { token: t.token })).status, 400);
});
