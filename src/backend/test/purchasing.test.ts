import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, createStaff, makeAdmin, registerTenant } from './helpers.ts';

after(closeApp);

test('vendor orders: place, receive in parts (stock moves), bill, pay, close short; money records are append-only', async () => {
  const t = await registerTenant();
  await api('PATCH', `/admin/clients/${t.tenantId}`, { token: (await makeAdmin()).token, body: { businessType: 'kirana' } });
  const O = `/outlets/${t.outletId}`;
  const cashier = await createStaff(t, 'cashier', 'C5');
  const mk = async (name: string, unit = 'pc') => (await api('POST', `${O}/items`, { token: t.token, body: { name, kind: 'product', unit, basePricePaise: 5000, gstRateBps: 0, hsnSac: '1006' } })).json;
  const rice = await mk('Rice', 'kg'), soap = await mk('Soap');
  const vendor = (await api('POST', `${O}/vendors`, { token: t.token, body: { name: 'Anaj Traders' } })).json;

  // a draft can be reworked; placing it makes it a record
  const draft = (await api('POST', `${O}/purchase-orders`, { token: t.token, body: { vendorId: vendor.id, expectedOn: '2000-01-01', lines: [{ itemId: rice.id, qty: 10, unitCostPaise: 4000 }] } })).json;
  assert.equal(draft.poNo, 1);
  assert.equal((await api('PATCH', `${O}/purchase-orders/${draft.id}`, { token: t.token, body: { lines: [{ itemId: rice.id, qty: 10, unitCostPaise: 4000 }, { itemId: soap.id, qty: 20, unitCostPaise: 1500 }] } })).status, 200);
  assert.equal((await api('POST', `${O}/purchase-receipts`, { token: t.token, body: { poId: draft.id, lines: [] } })).status, 400);
  const early = await api('GET', `${O}/purchase-orders/${draft.id}`, { token: t.token });
  assert.equal(early.json.status, 'draft'); assert.equal(early.json.orderedPaise, 10 * 4000 + 20 * 1500);
  assert.equal((await api('POST', `${O}/purchase-receipts`, { token: t.token, body: { poId: draft.id, lines: [{ poLineId: early.json.lines[0].id, qty: 1 }] } })).status, 409, 'cannot receive against a draft');
  assert.equal((await api('POST', `${O}/purchase-orders/${draft.id}/place`, { token: t.token })).status, 200);
  assert.equal((await api('PATCH', `${O}/purchase-orders/${draft.id}`, { token: t.token, body: { lines: [{ itemId: rice.id, qty: 1, unitCostPaise: 1 }] } })).status, 409, 'a placed order is not edited');
  assert.equal((await api('PATCH', `${O}/purchase-orders/${draft.id}`, { token: t.token, body: { note: 'Call before delivery' } })).status, 200);
  assert.equal((await api('POST', `${O}/purchase-orders`, { token: cashier, body: { vendorId: vendor.id, lines: [{ itemId: rice.id, qty: 1, unitCostPaise: 1 }] } })).status, 403, 'managers place orders');

  const listed = (await api('GET', `${O}/purchase-orders?status=ordered`, { token: cashier })).json;
  assert.equal(listed.length, 1); assert.equal(listed[0].overdue, true); assert.equal(listed[0].orderedPaise, 70000); assert.equal(listed[0].receivedRatio, 0);

  // first delivery: 6 of 10 kg rice at a better rate, no soap yet
  const lines = (await api('GET', `${O}/purchase-orders/${draft.id}`, { token: t.token })).json.lines;
  const rLine = lines.find((l: any) => l.name === 'Rice'), sLine = lines.find((l: any) => l.name === 'Soap');
  const r1 = await api('POST', `${O}/purchase-receipts`, { token: t.token, body: { poId: draft.id, billNo: 'AT-101', billDate: '2026-11-20', billAmountPaise: 25200, lines: [{ poLineId: rLine.id, qty: 6, unitCostPaise: 4000 }] } });
  assert.equal(r1.status, 201); assert.equal(r1.json.poStatus, 'partial'); assert.equal(r1.json.amountPaise, 25200);
  let stock = (await api('GET', `${O}/stock`, { token: t.token })).json;
  assert.equal(stock.find((s: any) => s.name === 'Rice').stockQty, 6, 'receiving moved the stock');
  assert.equal((await api('POST', `${O}/purchase-orders/${draft.id}/cancel`, { token: t.token })).status, 409, 'cannot cancel once goods arrived');
  let po = (await api('GET', `${O}/purchase-orders/${draft.id}`, { token: t.token })).json;
  assert.equal(po.status, 'partial'); assert.equal(po.lines.find((l: any) => l.name === 'Rice').remainingQty, 4);

  // the rest: 4 kg rice + 20 soap completes it; bill amount defaults to the lines
  const r2 = await api('POST', `${O}/purchase-receipts`, { token: t.token, body: { poId: draft.id, lines: [{ poLineId: rLine.id, qty: 4 }, { poLineId: sLine.id, qty: 20 }] } });
  assert.equal(r2.json.poStatus, 'received'); assert.equal(r2.json.amountPaise, 4 * 4000 + 20 * 1500);
  stock = (await api('GET', `${O}/stock`, { token: t.token })).json;
  assert.equal(stock.find((s: any) => s.name === 'Rice').stockQty, 10); assert.equal(stock.find((s: any) => s.name === 'Soap').stockQty, 20);
  assert.equal((await api('POST', `${O}/purchase-receipts`, { token: t.token, body: { poId: draft.id, lines: [{ poLineId: rLine.id, qty: 1 }] } })).status, 409, 'a completed order takes no more');

  // what we owe: 25,200 + 46,000 = 71,200
  const v = (await api('GET', `${O}/vendors`, { token: t.token })).json.find((x: any) => x.id === vendor.id);
  assert.equal(v.payablePaise, 71200); assert.equal(v.openOrders, 0);
  const pay = (body: object) => api('POST', `${O}/vendors/${vendor.id}/payments`, { token: t.token, body });
  assert.equal((await pay({ amountPaise: 25200, method: 'bank', receiptId: r1.json.id, ref: 'UTR123' })).status, 201);
  assert.equal((await pay({ amountPaise: 1, method: 'cash', receiptId: r1.json.id })).status, 422, 'a settled bill takes no more');
  const part = await pay({ amountPaise: 10000, method: 'cash' });
  assert.equal(part.json.balancePaise, 71200 - 25200 - 10000);
  assert.equal((await api('POST', `${O}/vendors/${vendor.id}/payments`, { token: cashier, body: { amountPaise: 5, method: 'cash' } })).status, 403);

  const ledger = (await api('GET', `${O}/vendors/${vendor.id}/ledger`, { token: cashier })).json;
  assert.equal(ledger.balancePaise, 36000); assert.equal(ledger.billedPaise, 71200); assert.equal(ledger.paidPaise, 35200);
  const b1 = ledger.bills.find((b: any) => b.billNo === 'AT-101');
  assert.equal(b1.duePaise, 0); assert.equal(b1.poNo, 1);
  assert.equal(ledger.bills.find((b: any) => b.id === r2.json.id).duePaise, 46000);
  assert.equal(ledger.payments.length, 2); assert.equal(ledger.orders[0].status, 'received');

  // direct receipt with no order, and cancel / close-short paths
  const direct = await api('POST', `${O}/purchase-receipts`, { token: t.token, body: { vendorId: vendor.id, billNo: 'D-1', lines: [{ itemId: soap.id, qty: 5, unitCostPaise: 1400 }] } });
  assert.equal(direct.status, 201); assert.equal(direct.json.poStatus, null);
  const o2 = (await api('POST', `${O}/purchase-orders`, { token: t.token, body: { vendorId: vendor.id, place: true, lines: [{ itemId: soap.id, qty: 10, unitCostPaise: 1500 }] } })).json;
  assert.equal(o2.poNo, 2);
  assert.equal((await api('POST', `${O}/purchase-orders/${o2.id}/close`, { token: t.token })).status, 409, 'nothing received: cancel, not close');
  assert.equal((await api('POST', `${O}/purchase-orders/${o2.id}/cancel`, { token: t.token })).json.status, 'cancelled');
  const o3 = (await api('POST', `${O}/purchase-orders`, { token: t.token, body: { vendorId: vendor.id, place: true, lines: [{ itemId: soap.id, qty: 10, unitCostPaise: 1500 }] } })).json;
  const o3l = (await api('GET', `${O}/purchase-orders/${o3.id}`, { token: t.token })).json.lines[0].id;
  await api('POST', `${O}/purchase-receipts`, { token: t.token, body: { poId: o3.id, lines: [{ poLineId: o3l, qty: 4 }] } });
  assert.equal((await api('POST', `${O}/purchase-orders/${o3.id}/close`, { token: t.token })).json.status, 'received');
  assert.equal((await api('GET', `${O}/purchase-orders/${o3.id}`, { token: t.token })).json.closedAt !== null, true);

  // another business sees none of it
  const other = await registerTenant();
  assert.equal((await api('GET', `/outlets/${other.outletId}/purchase-orders/${draft.id}`, { token: other.token })).status, 404);
  assert.equal((await api('GET', `/outlets/${other.outletId}/vendors/${vendor.id}/ledger`, { token: other.token })).status, 404);
});
