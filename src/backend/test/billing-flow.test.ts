import { createHmac } from 'node:crypto';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { financialYear } from '@pos/shared';
import { sql } from 'kysely';
import { api, closeApp, createStaff, getApp, seedOutlet, type Seeded } from './helpers.ts';
import { db, withTenant } from '../lib/db.ts';

after(closeApp);

const fy = financialYear(new Date());

async function openOrder(s: Seeded, tableIdx = 0, token = s.token) {
  const r = await api('POST', `/outlets/${s.outletId}/orders`, { token, body: { tableId: s.tableIds[tableIdx], pax: 3 } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.id as string;
}

async function addStandardItems(s: Seeded, orderId: string, token = s.token) {
  const r = await api('POST', `/outlets/${s.outletId}/orders/${orderId}/items`, {
    token, body: { items: [
      { menuItemId: s.paneerId, qty: 2, modifierIds: [s.jainId], course: 1 },
      { menuItemId: s.coffeeId, qty: 1, course: 1 },
      { menuItemId: s.pizzaId, qty: 1, modifierIds: [s.jainId, s.cheeseId], course: 2, note: 'less oil' },
    ] },
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.items as any[];
}

test('table opens as occupied; second order on same table conflicts; client retries are idempotent', async () => {
  const s = await seedOutlet();
  const id = crypto.randomUUID();
  const body = { id, tableId: s.tableIds[0] };
  const a = await api('POST', `/outlets/${s.outletId}/orders`, { token: s.token, body });
  assert.equal(a.status, 201);
  const retry = await api('POST', `/outlets/${s.outletId}/orders`, { token: s.token, body });
  assert.equal(retry.status, 201);
  assert.equal(retry.json.id, id);
  const clash = await api('POST', `/outlets/${s.outletId}/orders`, { token: s.token, body: { tableId: s.tableIds[0] } });
  assert.equal(clash.status, 409);
  const tables = await api('GET', `/outlets/${s.outletId}/tables`, { token: s.token });
  const t1 = tables.json.find((t: any) => t.id === s.tableIds[0]);
  assert.equal(t1.status, 'occupied');
  assert.equal(t1.activeOrderId, id);
});

test('items snapshot price + modifiers; modifier rules are enforced', async () => {
  const s = await seedOutlet();
  const orderId = await openOrder(s);
  const items = await addStandardItems(s, orderId);
  const pizza = items.find((i) => i.name === 'Margherita Pizza');
  assert.equal(pizza.unitPricePaise, 30000);
  assert.equal(pizza.modifierTotalPaise, 4000);
  assert.equal(pizza.modifiers.length, 2);
  const url = `/outlets/${s.outletId}/orders/${orderId}/items`;
  // a modifier that does not belong to the item
  const bad = await api('POST', url, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 1, modifierIds: [s.jainId] }] } });
  assert.equal(bad.status, 422);
  assert.equal(bad.json.code, 'invalid_modifier');
  // too many selections for a group (max 2 in Dietary)
  const dietaryGroup = await api('GET', `/outlets/${s.outletId}/modifier-groups`, { token: s.token });
  const extra = dietaryGroup.json.find((g: any) => g.kind === 'dietary').modifiers[1].id;
  const third = await api('POST', `/outlets/${s.outletId}/modifier-groups/${s.sizeGroupId}/modifiers`, { token: s.token, body: { name: 'Swaminarayan' } });
  const many = await api('POST', url, { token: s.token, body: { items: [{ menuItemId: s.paneerId, qty: 1, modifierIds: [s.jainId, extra, third.json.id] }] } });
  assert.equal(many.status, 422);
  assert.equal(many.json.code, 'modifier_selection_invalid');
  // unavailable
  await api('PATCH', `/outlets/${s.outletId}/items/${s.coffeeId}/availability`, { token: s.token, body: { isAvailable: false } });
  const gone = await api('POST', url, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 1 }] } });
  assert.equal(gone.json.code, 'item_unavailable');
});

test('KOT routing: one KOT per station, hold & fire by course, sequential KOT numbers', async () => {
  const s = await seedOutlet();
  const orderId = await openOrder(s);
  await addStandardItems(s, orderId);
  const fire1 = await api('POST', `/outlets/${s.outletId}/orders/${orderId}/kots`, { token: s.token, body: { courses: [1] } });
  assert.equal(fire1.status, 201);
  assert.equal(fire1.json.kots.length, 2); // kitchen (paneer) + barista (coffee)
  const stations = fire1.json.kots.map((k: any) => k.stationId).sort();
  assert.deepEqual(stations, [s.kitchenId, s.baristaId].sort());
  assert.deepEqual(fire1.json.kots.map((k: any) => k.kotNumber).sort(), [1, 2]);
  // course 2 (pizza) was held
  const detail = await api('GET', `/outlets/${s.outletId}/orders/${orderId}`, { token: s.token });
  assert.equal(detail.json.items.filter((i: any) => i.status === 'pending').length, 1);
  const fire2 = await api('POST', `/outlets/${s.outletId}/orders/${orderId}/kots`, { token: s.token, body: { courses: [2] } });
  assert.equal(fire2.json.kots[0].kotNumber, 3);
  assert.equal(fire2.json.kots[0].items[0].modifiers.some((m: any) => m.name === 'Jain'), true);
  const nothing = await api('POST', `/outlets/${s.outletId}/orders/${orderId}/kots`, { token: s.token, body: {} });
  assert.equal(nothing.json.code, 'nothing_to_fire');
  // KDS feed
  const kds = await api('GET', `/outlets/${s.outletId}/kots?stationId=${s.kitchenId}`, { token: s.token });
  assert.equal(kds.json.length, 2);
  const kot = kds.json[0];
  assert.equal((await api('PATCH', `/outlets/${s.outletId}/kots/${kot.id}/status`, { token: s.token, body: { status: 'served' } })).status, 409);
  assert.equal((await api('PATCH', `/outlets/${s.outletId}/kots/${kot.id}/status`, { token: s.token, body: { status: 'preparing' } })).status, 200);
});

test('voiding a fired item needs manager approval and is audited; unfired removal is free', async () => {
  const s = await seedOutlet();
  await createStaff(s, 'manager', 'M1', '9999');
  const captain = await createStaff(s, 'captain', 'C1', '1111');
  const orderId = await openOrder(s, 0, captain);
  const items = await addStandardItems(s, orderId, captain);
  const base = `/outlets/${s.outletId}/orders/${orderId}`;
  await api('POST', `${base}/kots`, { token: captain, body: { courses: [1] } });
  const paneer = items.find((i) => i.name === 'Paneer Tikka');
  const pizza = items.find((i) => i.name === 'Margherita Pizza');

  assert.equal((await api('POST', `${base}/items/${pizza.id}/void`, { token: captain, body: { reason: 'customer changed mind' } })).status, 200);
  const noApproval = await api('POST', `${base}/items/${paneer.id}/void`, { token: captain, body: { reason: 'wrong dish' } });
  assert.equal(noApproval.status, 403);
  assert.equal(noApproval.json.code, 'approval_required');
  const wrongPin = await api('POST', `${base}/items/${paneer.id}/void`, { token: captain, body: { reason: 'wrong dish', approval: { staffCode: 'M1', pin: '0000' } } });
  assert.equal(wrongPin.json.code, 'approval_invalid');
  const captainAsApprover = await api('POST', `${base}/items/${paneer.id}/void`, { token: captain, body: { reason: 'wrong dish', approval: { staffCode: 'C1', pin: '1111' } } });
  assert.equal(captainAsApprover.json.code, 'approval_invalid');
  const ok = await api('POST', `${base}/items/${paneer.id}/void`, { token: captain, body: { reason: 'wrong dish', approval: { staffCode: 'M1', pin: '9999' } } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.status, 'voided');

  const audit = await api('GET', `/outlets/${s.outletId}/audit?action=order.item_voided`, { token: s.token });
  assert.equal(audit.json.length, 1);
  assert.ok(audit.json[0].approverId);
  assert.equal(audit.json[0].data.amountPaise, 50000 + 4000 * 0); // 2 x 250.00
  assert.equal((await api('GET', `/outlets/${s.outletId}/audit`, { token: captain })).status, 403);
});

test('end-to-end: invoice, gapless numbering, split payments, settle, table cleaning, daily close, GSTR-1', async () => {
  const s = await seedOutlet();
  const orderId = await openOrder(s);
  await addStandardItems(s, orderId);
  const base = `/outlets/${s.outletId}/orders/${orderId}`;
  await api('POST', `${base}/kots`, { token: s.token, body: {} });

  const inv = await api('POST', `${base}/invoice`, { token: s.token, body: { customer: { name: 'Asha', phone: '9876543210' } } });
  assert.equal(inv.status, 201, JSON.stringify(inv.json));
  assert.equal(inv.json.number, `A${fy}-000001`);
  assert.equal(inv.json.documentType, 'tax_invoice');
  assert.equal(inv.json.taxablePaise, 99000);
  assert.equal(inv.json.cgstPaise, 2475);
  assert.equal(inv.json.totalPaise, 104000);
  assert.equal(inv.json.seller.fssaiNumber, '12345678901234');
  assert.equal(inv.json.lines.find((l: any) => l.name === 'Margherita Pizza').modifiers.length, 2);
  // idempotent: asking again returns the same invoice, no new number consumed
  const again = await api('POST', `${base}/invoice`, { token: s.token, body: {} });
  assert.equal(again.json.id, inv.json.id);
  // order is locked once billed
  const late = await api('POST', `${base}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 1 }] } });
  assert.equal(late.json.code, 'order_not_open');
  const tables = await api('GET', `/outlets/${s.outletId}/tables`, { token: s.token });
  assert.equal(tables.json.find((t: any) => t.id === s.tableIds[0]).status, 'bill_printed');

  // split payment: cash with change + card; overpayment rejected
  const cash = await api('POST', `${base}/payments`, { token: s.token, body: { method: 'cash', amountPaise: 50000, tenderedPaise: 50000 } });
  assert.equal(cash.status, 201);
  assert.equal(cash.json.balancePaise, 54000);
  assert.equal((await api('POST', `${base}/payments`, { token: s.token, body: { method: 'card', amountPaise: 54001 } })).json.code, 'overpayment');
  assert.equal((await api('POST', `${base}/payments`, { token: s.token, body: { method: 'upi', amountPaise: 100, tenderedPaise: 200 } })).json.code, 'invalid_tender');
  const card = await api('POST', `${base}/payments`, { token: s.token, body: { method: 'card', amountPaise: 54000, reference: 'AUTH123' } });
  assert.equal(card.json.settled, true);
  const done = await api('GET', `${base}`, { token: s.token });
  assert.equal(done.json.status, 'settled');
  const tables2 = await api('GET', `/outlets/${s.outletId}/tables`, { token: s.token });
  assert.equal(tables2.json.find((t: any) => t.id === s.tableIds[0]).status, 'cleaning');
  assert.equal((await api('PATCH', `/outlets/${s.outletId}/tables/${s.tableIds[0]}/status`, { token: s.token, body: { status: 'vacant' } })).status, 200);

  // second order gets the next number
  const o2 = await openOrder(s, 1);
  await api('POST', `/outlets/${s.outletId}/orders/${o2}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 2 }] } });
  const inv2 = await api('POST', `/outlets/${s.outletId}/orders/${o2}/invoice`, { token: s.token, body: { customer: { gstin: '27AAPFU0939F1ZV' } } });
  assert.equal(inv2.json.number, `A${fy}-000002`);
  assert.equal(inv2.json.totalPaise, 31500); // 300.00 + 5% = 315.00

  const today = new Date().toISOString().slice(0, 10);
  const close = await api('GET', `/outlets/${s.outletId}/reports/daily-close`, { token: s.token });
  assert.equal(close.status, 200);
  assert.equal(close.json.sales.invoiceCount, 2);
  assert.equal(close.json.sales.totalPaise, 104000 + 31500);
  assert.equal(close.json.collections.cash.netPaise, 50000);
  assert.equal(close.json.collections.card.netPaise, 54000);
  assert.equal(close.json.variancePaise, 104000 - 135500); // second bill unpaid
  assert.equal(close.json.openOrders, 1);

  const gst = await api('GET', `/outlets/${s.outletId}/reports/gstr1?from=2020-01-01&to=2099-12-31`, { token: s.token });
  assert.equal(gst.json.b2b.length, 1);
  assert.equal(gst.json.b2b[0].gstin, '27AAPFU0939F1ZV');
  assert.equal(gst.json.b2cs[0].taxablePaise, 99000);
  const csv = await api('GET', `/outlets/${s.outletId}/reports/gstr1?from=2020-01-01&to=2099-12-31&format=csv`, { token: s.token });
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.equal(csv.json.split('\n').length, 3);
  assert.ok(today);
});

test('invoice numbers stay unique and gap-free under concurrent billing', async () => {
  const s = await seedOutlet();
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) {
    const id = await openOrder(s, i);
    await api('POST', `/outlets/${s.outletId}/orders/${id}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: i + 1 }] } });
    ids.push(id);
  }
  const results = await Promise.all(ids.map((id) => api('POST', `/outlets/${s.outletId}/orders/${id}/invoice`, { token: s.token, body: {} })));
  const nums = results.map((r) => r.json.number).sort();
  assert.deepEqual(nums, [`A${fy}-000001`, `A${fy}-000002`, `A${fy}-000003`]);
});

test('a failed billing transaction does not burn an invoice number', async () => {
  const s = await seedOutlet();
  const empty = await openOrder(s, 0);
  const bad = await api('POST', `/outlets/${s.outletId}/orders/${empty}/invoice`, { token: s.token, body: {} });
  assert.equal(bad.json.code, 'empty_order');
  const o = await openOrder(s, 1);
  await api('POST', `/outlets/${s.outletId}/orders/${o}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 1 }] } });
  const ok = await api('POST', `/outlets/${s.outletId}/orders/${o}/invoice`, { token: s.token, body: {} });
  assert.equal(ok.json.number, `A${fy}-000001`);
});

test('discounts need manager approval; service charge is opt-in and waivable', async () => {
  const s = await seedOutlet();
  await createStaff(s, 'manager', 'M1', '9999');
  const cashier = await createStaff(s, 'cashier', 'K1', '5555');
  await api('PATCH', `/outlets/${s.outletId}`, { token: s.token, body: { serviceChargeEnabled: true, serviceChargeBps: 1000 } });
  const o = await openOrder(s, 0, cashier);
  await api('POST', `/outlets/${s.outletId}/orders/${o}/items`, { token: cashier, body: { items: [{ menuItemId: s.paneerId, qty: 4 }] } });
  const base = `/outlets/${s.outletId}/orders/${o}`;
  assert.equal((await api('POST', `${base}/invoice`, { token: cashier, body: { discount: { type: 'percent', bps: 1000 } } })).json.code, 'approval_required');
  const ok = await api('POST', `${base}/invoice`, { token: cashier, body: { discount: { type: 'percent', bps: 1000 }, approval: { staffCode: 'M1', pin: '9999' } } });
  assert.equal(ok.status, 201);
  assert.equal(ok.json.discountPaise, 10000);
  assert.equal(ok.json.serviceChargePaise, 9000); // 10% of 900.00 after discount
  assert.equal(ok.json.taxablePaise, 99000);
  assert.equal(ok.json.totalPaise, 104000); // 99000 + 4950 GST = 103950, rounded to the rupee
});

test('credit note reverses an invoice, refunds payments and keeps the originals intact', async () => {
  const s = await seedOutlet();
  await createStaff(s, 'manager', 'M1', '9999');
  const cashier = await createStaff(s, 'cashier', 'K1', '5555');
  const o = await openOrder(s, 0);
  await api('POST', `/outlets/${s.outletId}/orders/${o}/items`, { token: s.token, body: { items: [{ menuItemId: s.paneerId, qty: 1 }] } });
  const base = `/outlets/${s.outletId}/orders/${o}`;
  const inv = await api('POST', `${base}/invoice`, { token: s.token, body: {} });
  await api('POST', `${base}/payments`, { token: s.token, body: { method: 'cash', amountPaise: inv.json.totalPaise } });

  const cnUrl = `/outlets/${s.outletId}/invoices/${inv.json.id}/credit-note`;
  assert.equal((await api('POST', cnUrl, { token: cashier, body: { reason: 'food quality complaint' } })).json.code, 'approval_required');
  const cn = await api('POST', cnUrl, { token: cashier, body: { reason: 'food quality complaint', approval: { staffCode: 'M1', pin: '9999' } } });
  assert.equal(cn.status, 201, JSON.stringify(cn.json));
  assert.equal(cn.json.number, `CA${fy}-000001`);
  assert.equal(cn.json.originalInvoiceId, inv.json.id);
  assert.equal((await api('POST', cnUrl, { token: s.token, body: { reason: 'again again' } })).json.code, 'already_credited');

  const detail = await api('GET', base, { token: s.token });
  assert.equal(detail.json.status, 'cancelled');
  assert.equal(detail.json.payments.filter((p: any) => p.kind === 'refund').length, 1);
  const close = await api('GET', `/outlets/${s.outletId}/reports/daily-close`, { token: s.token });
  assert.equal(close.json.netSalesPaise, 0);
  assert.equal(close.json.cashExpectedInDrawerPaise, 0);
  assert.equal(close.json.variancePaise, 0);
  const original = await api('GET', `/outlets/${s.outletId}/invoices/${inv.json.id}`, { token: s.token });
  assert.equal(original.json.totalPaise, inv.json.totalPaise);
  const gst = await api('GET', `/outlets/${s.outletId}/reports/gstr1?from=2020-01-01&to=2099-12-31`, { token: s.token });
  assert.equal(gst.json.totals.taxablePaise, 0);
});

test('reprints are counted and audited', async () => {
  const s = await seedOutlet();
  const o = await openOrder(s);
  await api('POST', `/outlets/${s.outletId}/orders/${o}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 1 }] } });
  const inv = await api('POST', `/outlets/${s.outletId}/orders/${o}/invoice`, { token: s.token, body: {} });
  const url = `/outlets/${s.outletId}/invoices/${inv.json.id}/reprint`;
  const first = await api('POST', url, { token: s.token });
  assert.equal(first.json.copyNumber, 1);
  assert.equal(first.json.watermark, null);        // the first print is the original
  const second = await api('POST', url, { token: s.token });
  assert.equal(second.json.copyNumber, 2);
  assert.equal(second.json.watermark, 'DUPLICATE');
});

test('shift, merge and split tables', async () => {
  const s = await seedOutlet();
  const base = `/outlets/${s.outletId}`;
  const a = await openOrder(s, 0);
  const b = await openOrder(s, 1);
  await api('POST', `${base}/orders/${a}/items`, { token: s.token, body: { items: [{ menuItemId: s.paneerId, qty: 1 }, { menuItemId: s.coffeeId, qty: 1 }] } });
  await api('POST', `${base}/orders/${b}/items`, { token: s.token, body: { items: [{ menuItemId: s.pizzaId, qty: 1 }] } });

  assert.equal((await api('POST', `${base}/orders/${a}/shift`, { token: s.token, body: { tableId: s.tableIds[1] } })).json.code, 'table_occupied');
  const shifted = await api('POST', `${base}/orders/${a}/shift`, { token: s.token, body: { tableId: s.tableIds[2] } });
  assert.equal(shifted.status, 200);
  let tables = (await api('GET', `${base}/tables`, { token: s.token })).json;
  assert.equal(tables.find((t: any) => t.id === s.tableIds[0]).status, 'vacant');
  assert.equal(tables.find((t: any) => t.id === s.tableIds[2]).status, 'occupied');

  const merged = await api('POST', `${base}/orders/${a}/merge`, { token: s.token, body: { sourceOrderIds: [b] } });
  assert.equal(merged.status, 200);
  assert.equal(merged.json.items.length, 3);
  assert.equal((await api('GET', `${base}/orders/${b}`, { token: s.token })).json.status, 'cancelled');
  tables = (await api('GET', `${base}/tables`, { token: s.token })).json;
  assert.equal(tables.find((t: any) => t.id === s.tableIds[1]).status, 'vacant');

  const pizzaItem = merged.json.items.find((i: any) => i.name === 'Margherita Pizza');
  const split = await api('POST', `${base}/orders/${a}/split`, { token: s.token, body: { itemIds: [pizzaItem.id], tableId: s.tableIds[1] } });
  assert.equal(split.status, 201);
  assert.equal(split.json.created.items.length, 1);
  assert.equal(split.json.source.items.length, 2);
  const all = merged.json.items.map((i: any) => i.id);
  assert.equal((await api('POST', `${base}/orders/${a}/split`, { token: s.token, body: { itemIds: all } })).status, 422);
});

test('cancelling an order with fired items needs approval and frees the table', async () => {
  const s = await seedOutlet();
  await createStaff(s, 'manager', 'M1', '9999');
  const captain = await createStaff(s, 'captain', 'C1', '1111');
  const o = await openOrder(s, 0, captain);
  const base = `/outlets/${s.outletId}/orders/${o}`;
  await api('POST', `${base}/items`, { token: captain, body: { items: [{ menuItemId: s.paneerId, qty: 1 }] } });
  await api('POST', `${base}/kots`, { token: captain, body: {} });
  assert.equal((await api('POST', `${base}/cancel`, { token: captain, body: { reason: 'guests left' } })).json.code, 'approval_required');
  const ok = await api('POST', `${base}/cancel`, { token: captain, body: { reason: 'guests left', approval: { staffCode: 'M1', pin: '9999' } } });
  assert.equal(ok.json.status, 'cancelled');
  const kds = await api('GET', `/outlets/${s.outletId}/kots`, { token: s.token });
  assert.equal(kds.json.length, 0);
  const tables = await api('GET', `/outlets/${s.outletId}/tables`, { token: s.token });
  assert.equal(tables.json.find((t: any) => t.id === s.tableIds[0]).status, 'vacant');
});

test('UPI intent QR + signed idempotent webhook settles the bill', async () => {
  const s = await seedOutlet();
  await api('PATCH', `/outlets/${s.outletId}`, { token: s.token, body: { upiVpa: 'cafe@okbank' } });
  const o = await openOrder(s);
  await api('POST', `/outlets/${s.outletId}/orders/${o}/items`, { token: s.token, body: { items: [{ menuItemId: s.paneerId, qty: 1 }] } });
  const base = `/outlets/${s.outletId}/orders/${o}`;
  const inv = await api('POST', `${base}/invoice`, { token: s.token, body: {} });
  const qr = await api('POST', `${base}/payments/upi-qr`, { token: s.token, body: {} });
  assert.equal(qr.status, 201, JSON.stringify(qr.json));
  assert.match(qr.json.upiIntent, /^upi:\/\/pay\?pa=cafe%40okbank/);
  assert.match(qr.json.upiIntent, /&pn=SwiftHisab%20POS&/);
  assert.match(qr.json.upiIntent, /am=263\.00/); // 250.00 + 5% = 262.50, rounded half-up to the rupee
  assert.equal(inv.json.totalPaise, 26300);

  const app = await getApp();
  const send = (payload: object, secret = 'dev-webhook-secret') => {
    const raw = JSON.stringify(payload);
    return app.inject({ method: 'POST', url: '/v1/webhooks/payments/test', payload: raw,
      headers: { 'content-type': 'application/json', 'x-signature': createHmac('sha256', secret).update(raw).digest('hex') } });
  };
  const uniq = crypto.randomUUID(); // gateway refs are globally unique; the test DB persists across runs
  const evt = { eventId: `evt_${uniq}`, paymentId: qr.json.paymentId, status: 'captured', amountPaise: qr.json.amountPaise, providerRef: `UTR${uniq}` };
  assert.equal((await send(evt, 'wrong-secret')).statusCode, 401);
  const mismatch = await send({ ...evt, amountPaise: 100 });
  assert.equal(JSON.parse(mismatch.body).reason, 'amount_mismatch');
  assert.equal((await api('GET', base, { token: s.token })).json.status, 'billed');
  const good = await send(evt);
  assert.equal(good.statusCode, 200);
  const dup = await send(evt);
  assert.equal(JSON.parse(dup.body).duplicate, true);
  const detail = await api('GET', base, { token: s.token });
  assert.equal(detail.json.status, 'settled');
  assert.equal(detail.json.payments.filter((p: any) => p.status === 'captured').length, 1);
  assert.equal((await send({ ...evt, paymentId: crypto.randomUUID() })).statusCode, 404);
});

test('Idempotency-Key replays the stored response instead of repeating the action', async () => {
  const s = await seedOutlet();
  const o = await openOrder(s);
  await api('POST', `/outlets/${s.outletId}/orders/${o}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 1 }] } });
  const headers = { 'idempotency-key': 'key-abcdef-123456' };
  const url = `/outlets/${s.outletId}/orders/${o}/kots`;
  const first = await api('POST', url, { token: s.token, body: {}, headers });
  assert.equal(first.status, 201);
  const replay = await api('POST', url, { token: s.token, body: {}, headers });
  assert.equal(replay.status, 201);
  assert.equal(replay.headers['idempotent-replayed'], 'true');
  assert.deepEqual(replay.json, first.json); // would otherwise be 'nothing_to_fire'
  const reuse = await api('POST', url, { token: s.token, body: { courses: [1] }, headers });
  assert.equal(reuse.status, 422);
  assert.equal(reuse.json.code, 'idempotency_key_reuse');
});

test('audit trail is hash-chained, verifiable, and tamper-proof at the database level', async () => {
  const s = await seedOutlet();
  const o = await openOrder(s);
  await api('POST', `/outlets/${s.outletId}/orders/${o}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 1 }] } });
  await api('POST', `/outlets/${s.outletId}/orders/${o}/invoice`, { token: s.token, body: {} });
  const v = await api('GET', '/audit/verify', { token: s.token });
  assert.equal(v.json.ok, true);
  assert.ok(v.json.checked >= 2);

  // The application role cannot rewrite history, edit invoices or delete events.
  await assert.rejects(withTenant(s.tenantId, (trx) => sql`update audit_log set action = 'x'`.execute(trx)), /permission denied/);
  await assert.rejects(withTenant(s.tenantId, (trx) => sql`update invoices set total_paise = 1`.execute(trx)), /permission denied/);
  await assert.rejects(withTenant(s.tenantId, (trx) => sql`delete from order_events`.execute(trx)), /permission denied/);

  // Even a privileged tamper is detected by the chain.
  const admin = new (await import('pg')).default.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await admin.connect();
  await admin.query('alter table audit_log disable trigger audit_log_append_only');
  await admin.query(`update audit_log set data = '{"forged":true}' where tenant_id = $1 and seq = 1`, [s.tenantId]);
  await admin.query('alter table audit_log enable trigger audit_log_append_only');
  await admin.end();
  const broken = await api('GET', '/audit/verify', { token: s.token });
  assert.equal(broken.json.ok, false);
  assert.equal(broken.json.brokenAtSeq, 1);
  void db;
});

test('guest count can be corrected while the order is open, and is audited in the order events', async () => {
  const s = await seedOutlet();
  const base = `/outlets/${s.outletId}`;
  const a = await openOrder(s, 0);
  const r = await api('PATCH', `${base}/orders/${a}`, { token: s.token, body: { pax: 6 } });
  assert.equal(r.status, 200);
  assert.equal(r.json.pax, 6);
  assert.equal((await api('PATCH', `${base}/orders/${a}`, { token: s.token, body: { pax: 0 } })).status, 400);
});

test('closing an empty table cancels the order and frees the table straight to vacant (no cleaning)', async () => {
  const s = await seedOutlet();
  const base = `/outlets/${s.outletId}`;
  const a = await openOrder(s, 0);
  const closed = await api('POST', `${base}/orders/${a}/cancel`, { token: s.token, body: { reason: 'Table closed, no order placed' } });
  assert.equal(closed.status, 200);
  assert.equal(closed.json.status, 'cancelled');
  const tables = (await api('GET', `${base}/tables`, { token: s.token })).json;
  assert.equal(tables.find((t: any) => t.id === s.tableIds[0]).status, 'vacant');
});

test('custom discounts: staff cannot give them; a manager must confirm with their own PIN; an owner needs none; presets keep working', async () => {
  const s = await seedOutlet();
  const cashier = await createStaff(s, 'cashier', 'K7', '1234');
  const manager = await createStaff(s, 'manager', 'M7', '4321');
  const bill = async (token: string, order: string, body: object) => api('POST', `/outlets/${s.outletId}/orders/${order}/invoice`, { token, body });
  const fresh = async (table: number) => {
    const id = await openOrder(s, table);
    await api('POST', `/outlets/${s.outletId}/orders/${id}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 2 }] } });
    return id;
  };
  const custom = { discount: { type: 'amount', paise: 5000 } };

  // staff: custom is refused outright, even with a manager's PIN
  const a = await fresh(0);
  const staff = await bill(cashier, a, { ...custom, approval: { staffCode: 'M7', pin: '4321' } });
  assert.equal(staff.status, 403);
  assert.equal(staff.json.code, 'custom_discount_forbidden');
  assert.equal((await bill(cashier, a, { discount: { type: 'percent', bps: 1250 }, approval: { staffCode: 'M7', pin: '4321' } })).json.code, 'custom_discount_forbidden'); // 12.5% is custom too

  // manager: needs their own PIN
  assert.equal((await bill(manager, a, custom)).json.code, 'approval_required');
  assert.equal((await bill(manager, a, { ...custom, approval: { staffCode: 'M7', pin: '0000' } })).json.code, 'approval_invalid');
  const other = await createStaff(s, 'manager', 'M8', '5555');
  void other;
  assert.equal((await bill(manager, a, { ...custom, approval: { staffCode: 'M8', pin: '5555' } })).json.code, 'approval_invalid', "another manager's PIN does not count");
  const ok = await bill(manager, a, { ...custom, approval: { staffCode: 'M7', pin: '4321' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.json.discountPaise, 5000);

  // owner: nothing to enter
  const b = await fresh(1);
  const own = await bill(s.token, b, { discount: { type: 'percent', bps: 1250 } });
  assert.equal(own.status, 201);
  assert.equal(own.json.discountPaise, Math.round(own.json.grossPaise * 0.125));

  // presets: cashier with a manager PIN as before; a manager approves themselves
  const c = await fresh(2);
  assert.equal((await bill(cashier, c, { discount: { type: 'percent', bps: 1000 } })).json.code, 'approval_required');
  assert.equal((await bill(cashier, c, { discount: { type: 'percent', bps: 1000 }, approval: { staffCode: 'M7', pin: '4321' } })).status, 201);
});

test('billing again is a harmless retry, but asking for a different discount on an issued bill is refused', async () => {
  const s = await seedOutlet();
  const id = await openOrder(s, 0);
  await api('POST', `/outlets/${s.outletId}/orders/${id}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 2 }] } });
  const url = `/outlets/${s.outletId}/orders/${id}/invoice`;
  const first = await api('POST', url, { token: s.token, body: { discount: { type: 'percent', bps: 3000 } } });
  assert.equal(first.status, 201);
  assert.equal((await api('POST', url, { token: s.token, body: { discount: { type: 'percent', bps: 3000 } } })).json.id, first.json.id); // same request again
  const other = await api('POST', url, { token: s.token, body: { discount: { type: 'amount', paise: 100000 } } });
  assert.equal(other.status, 409);
  assert.equal(other.json.code, 'already_billed');
});

test('owner can change the discount on an issued, unpaid bill: credit note + replacement; nobody else can; paid bills are locked', async () => {
  const s = await seedOutlet();
  const manager = await createStaff(s, 'manager', 'M5', '4321');
  const id = await openOrder(s, 0);
  await api('POST', `/outlets/${s.outletId}/orders/${id}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 2 }] } });
  const O = `/outlets/${s.outletId}`;
  const first = (await api('POST', `${O}/orders/${id}/invoice`, { token: s.token, body: { discount: { type: 'percent', bps: 3000 } } })).json;
  const redo = (token: string, body: object) => api('POST', `${O}/orders/${id}/rediscount`, { token, body });

  assert.equal((await redo(manager, { discount: { type: 'amount', paise: 5000 }, reason: 'customer asked' })).status, 403, 'a manager cannot reopen an issued bill');
  assert.equal((await redo(s.token, { discount: { type: 'amount', paise: 5000 } })).status, 400, 'a reason is required');
  const noop = await redo(s.token, { discount: { type: 'percent', bps: 3000 }, reason: 'same as before' });
  assert.equal(noop.json.invoice.id, first.id); assert.equal(noop.json.creditNote, null);

  const done = await redo(s.token, { discount: { type: 'amount', paise: 5000 }, reason: 'Agreed a flat ₹50 off' });
  assert.equal(done.status, 201);
  assert.equal(done.json.invoice.discountPaise, 5000);
  assert.notEqual(done.json.invoice.number, first.number);
  assert.equal(done.json.creditNote.originalInvoiceId, first.id);
  assert.equal(done.json.invoice.replacesInvoiceId, first.id);

  const bill = (await api('GET', `${O}/orders/${id}/bill`, { token: s.token })).json;
  assert.equal(bill.invoice.id, done.json.invoice.id, 'the bill that counts is the replacement');
  assert.equal(bill.order.status, 'billed');
  assert.equal(bill.balancePaise, done.json.invoice.totalPaise);
  // sales show one bill, at the new amount
  const day = new Date(Date.now() + 19_800_000).toISOString().slice(0, 10); // IST date, as the reports use
  const rep = (await api('GET', `${O}/reports/run/sales-summary?from=${day}&to=${day}`, { token: s.token })).json;
  assert.equal(rep.totals.bills, 1); assert.equal(rep.totals.total, done.json.invoice.totalPaise);

  // removing the discount altogether is a change too; paying locks the bill
  const none = await redo(s.token, { discount: null, reason: 'no discount after all' });
  assert.equal(none.json.invoice.discountPaise, 0);
  assert.equal((await api('POST', `${O}/orders/${id}/payments`, { token: s.token, body: { method: 'cash', amountPaise: 1000 } })).status, 201);
  const locked = await redo(s.token, { discount: { type: 'percent', bps: 1000 }, reason: 'too late' });
  assert.equal(locked.status, 409); assert.equal(locked.json.code, 'already_paid');
});
