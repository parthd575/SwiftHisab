import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, createStaff, seedOutlet, type Seeded } from './helpers.ts';

after(closeApp);

async function sale(s: Seeded, tableIdx: number, items: { id: string; qty: number }[], pay: 'cash' | 'card' | null) {
  const o = await api('POST', `/outlets/${s.outletId}/orders`, { token: s.token, body: { tableId: s.tableIds[tableIdx] } });
  const base = `/outlets/${s.outletId}/orders/${o.json.id}`;
  await api('POST', `${base}/items`, { token: s.token, body: { items: items.map((i) => ({ menuItemId: i.id, qty: i.qty })) } });
  const inv = await api('POST', `${base}/invoice`, { token: s.token, body: {} });
  if (pay) await api('POST', `${base}/payments`, { token: s.token, body: { method: pay, amountPaise: inv.json.totalPaise } });
  return inv.json;
}
// Outlets report in their own timezone (IST), which can be a different calendar day than UTC.
const ist = (offsetDays = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() + offsetDays * 86_400_000));
const today = () => ist();
const range = (s: Seeded, from = '2020-01-01', to = '2099-12-31') => api('GET', `/outlets/${s.outletId}/reports/overview?from=${from}&to=${to}`, { token: s.token });

test('overview aggregates sales, hours, top items, payment and channel mix', async () => {
  const s = await seedOutlet();
  const a = await sale(s, 0, [{ id: s.paneerId, qty: 2 }, { id: s.coffeeId, qty: 1 }], 'cash'); // 650 + 5% = 682.50 -> 683
  const b = await sale(s, 1, [{ id: s.coffeeId, qty: 2 }], 'card');
  const r = await range(s, ist(-2), ist(1));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const o = r.json;
  assert.equal(o.range.days, 4);
  assert.equal(o.kpis.netSalesPaise, a.totalPaise + b.totalPaise);
  assert.equal(o.kpis.bills, 2);
  assert.equal(o.kpis.paidBills, 2);
  assert.equal(o.kpis.avgBillPaise, Math.round((a.totalPaise + b.totalPaise) / 2));
  assert.equal(o.daily.length, 4);
  assert.equal(o.previousDaily.length, 4);
  assert.equal(o.daily.reduce((x: number, d: any) => x + d.netPaise, 0), o.kpis.netSalesPaise);
  assert.equal(o.hourly.length, 24);
  assert.equal(o.hourly.reduce((x: number, h: any) => x + h.netPaise, 0), o.kpis.netSalesPaise);
  assert.equal(o.topItems[0].name, 'Paneer Tikka');
  assert.equal(o.topItems.find((t: any) => t.name === 'Cold Coffee').qty, 3);
  assert.deepEqual(o.payments.map((p: any) => p.method).sort(), ['card', 'cash']);
  assert.equal(o.channels[0].channel, 'dine_in');
  assert.equal(o.openOrders, 0);
});

test('a credit note removes the sale from every aggregate', async () => {
  const s = await seedOutlet();
  const inv = await sale(s, 0, [{ id: s.paneerId, qty: 1 }], 'cash');
  await api('POST', `/outlets/${s.outletId}/invoices/${inv.id}/credit-note`, { token: s.token, body: { reason: 'complaint raised' } });
  const o = (await range(s, today(), today())).json;
  assert.equal(o.kpis.netSalesPaise, 0);
  assert.equal(o.kpis.bills, 0);
  assert.equal(o.kpis.paidBills, 0);
  assert.equal(o.kpis.taxPaise, 0);
  assert.deepEqual(o.topItems, []);
  assert.deepEqual(o.payments, []);
  assert.equal(o.exceptions.counts['invoice.credit_note_issued'], 1);
});

test('previous period is the equally long window just before the range', async () => {
  const s = await seedOutlet();
  await sale(s, 0, [{ id: s.coffeeId, qty: 1 }], null);
  const o = (await range(s, today(), today())).json;
  assert.deepEqual(o.previous, { from: ist(-1), to: ist(-1) });
  assert.equal(o.previousKpis.netSalesPaise, 0);
  assert.equal(o.kpis.netSalesPaise, 0);   // billed but not paid: not a sale yet
  assert.equal(o.kpis.bills, 0);
  assert.equal(o.openOrders, 1);
});

test('sales count only what was paid; paid bills only those paid in full', async () => {
  const s = await seedOutlet();
  const full = await sale(s, 0, [{ id: s.coffeeId, qty: 1 }], 'cash');
  await sale(s, 1, [{ id: s.coffeeId, qty: 1 }], null);
  const part = await sale(s, 2, [{ id: s.paneerId, qty: 1 }], null);
  const paid = await api('POST', `/outlets/${s.outletId}/orders/${part.orderId}/payments`, { token: s.token, body: { method: 'cash', amountPaise: 100 } });
  assert.equal(paid.status, 201, JSON.stringify(paid.json));
  const o = (await range(s, today(), today())).json;
  assert.equal(o.kpis.netSalesPaise, full.totalPaise + 100);
  assert.equal(o.kpis.bills, 2);
  assert.equal(o.kpis.avgBillPaise, Math.round((full.totalPaise + 100) / 2));
  assert.equal(o.hourly.reduce((x: number, h: any) => x + h.netPaise, 0), o.kpis.netSalesPaise);
  assert.equal(o.channels[0].netPaise, o.kpis.netSalesPaise);
  assert.equal(o.kpis.paidBills, 1);
  assert.equal(o.daily[0].paidBills, 1);
});

test('overview is manager-only and validates the range', async () => {
  const s = await seedOutlet();
  const captain = await createStaff(s, 'captain', 'C1');
  assert.equal((await api('GET', `/outlets/${s.outletId}/reports/overview?from=2026-01-01&to=2026-01-02`, { token: captain })).status, 403);
  assert.equal((await range(s, '2026-02-01', '2026-01-01')).status, 400);
  assert.equal((await range(s, '2020-01-01', '2026-01-01')).status, 400);
});
