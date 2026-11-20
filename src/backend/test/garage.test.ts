import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, registerTenant, type Tenant } from './helpers.ts';

after(closeApp);

const item = async (t: Tenant, body: Record<string, unknown>) => {
  const r = await api('POST', `/outlets/${t.outletId}/items`, { token: t.token, body: { gstRateBps: 1800, ...body } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json;
};
const vehicle = async (t: Tenant, regNo = 'gj 01 ab 1234') => {
  const r = await api('POST', `/outlets/${t.outletId}/vehicles`, { token: t.token, body: { regNo, make: 'Maruti', model: 'Swift', owner: { name: 'Kiran Shah', phone: '9825012345' } } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json;
};

test('vehicles: registration is normalised and unique; the owner is created with it', async () => {
  const t = await registerTenant();
  const v = await vehicle(t);
  assert.equal(v.regNo, 'GJ01AB1234');
  const dup = await api('POST', `/outlets/${t.outletId}/vehicles`, { token: t.token, body: { regNo: 'GJ-01-AB-1234' } });
  assert.equal(dup.status, 409);
  const found = await api('GET', `/outlets/${t.outletId}/vehicles?q=gj01ab`, { token: t.token });
  assert.equal(found.json[0].ownerName, 'Kiran Shah');
  const byOwner = await api('GET', `/outlets/${t.outletId}/vehicles?q=kiran`, { token: t.token });
  assert.equal(byOwner.json.length, 1);
});

test('job card: open, move through the flow one step at a time, add labour and parts, bill, pay -> delivered, stock and history follow', async () => {
  const t = await registerTenant();
  const labour = await item(t, { name: 'General service', kind: 'service', unit: 'pc', basePricePaise: 150000, hsnSac: '9987' });
  const hourly = await item(t, { name: 'Wheel alignment', kind: 'service', unit: 'hr', basePricePaise: 60000, hsnSac: '9987' });
  const filter = await item(t, { name: 'Oil filter', kind: 'part', unit: 'pc', basePricePaise: 30000, hsnSac: '8421', trackStock: true });
  await api('POST', `/outlets/${t.outletId}/stock/movements`, { token: t.token, body: { itemId: filter.id, kind: 'opening', qty: 5 } });
  const v = await vehicle(t);

  const opened = await api('POST', `/outlets/${t.outletId}/jobs`, { token: t.token, body: { vehicleId: v.id, odometerKm: 45210, complaint: 'Engine noise at idle' } });
  assert.equal(opened.status, 201);
  assert.equal(opened.json.jobNo, 1);
  assert.equal(opened.json.status, 'received');
  const jobId = opened.json.id as string;
  assert.equal((await api('POST', `/outlets/${t.outletId}/jobs`, { token: t.token, body: { vehicleId: v.id } })).json.code, 'vehicle_in_workshop');

  const patch = (body: object) => api('PATCH', `/outlets/${t.outletId}/jobs/${jobId}`, { token: t.token, body });
  const skip = await patch({ status: 'approved' });
  assert.equal(skip.status, 422);
  assert.equal(skip.json.code, 'job_step_skipped');
  assert.equal((await patch({ status: 'inspecting' })).status, 200);
  assert.equal((await patch({ status: 'estimate' })).status, 200);

  const detail = (await api('GET', `/outlets/${t.outletId}/jobs/${jobId}`, { token: t.token })).json;
  const orderId = detail.job.orderId as string;
  assert.equal(detail.job.regNo, 'GJ01AB1234');
  assert.equal(detail.order.channel, 'job');
  assert.equal(detail.order.customer.name, 'Kiran Shah');
  const add = await api('POST', `/outlets/${t.outletId}/orders/${orderId}/items`, { token: t.token, body: { items: [{ menuItemId: labour.id, qty: 1 }, { menuItemId: hourly.id, qty: 1.5 }, { menuItemId: filter.id, qty: 2 }] } });
  assert.equal(add.status, 201, JSON.stringify(add.json));
  assert.deepEqual(add.json.items.map((i: any) => i.kind).sort(), ['part', 'service', 'service']);

  const approved = await patch({ status: 'approved' });
  assert.ok(approved.json.approvedAt, 'approval time recorded');
  await patch({ status: 'in_progress' });
  await patch({ status: 'ready' });
  const board = await api('GET', `/outlets/${t.outletId}/jobs`, { token: t.token });
  assert.equal(board.json.length, 1);
  assert.equal(board.json[0].subtotalPaise, 150000 + 90000 + 60000); // labour + 1.5h alignment + 2 filters

  const inv = await api('POST', `/outlets/${t.outletId}/orders/${orderId}/invoice`, { token: t.token, body: {} });
  assert.equal(inv.status, 201);
  const paid = await api('POST', `/outlets/${t.outletId}/orders/${orderId}/payments`, { token: t.token, body: { method: 'upi', amountPaise: inv.json.totalPaise } });
  assert.equal(paid.json.settled, true);

  const after = (await api('GET', `/outlets/${t.outletId}/jobs/${jobId}`, { token: t.token })).json;
  assert.equal(after.job.status, 'delivered');
  assert.equal((await api('GET', `/outlets/${t.outletId}/jobs`, { token: t.token })).json.length, 0, 'delivered jobs leave the live board');
  assert.equal((await api('PATCH', `/outlets/${t.outletId}/jobs/${jobId}`, { token: t.token, body: { status: 'ready' } })).json.code, 'job_closed');

  const stock = (await api('GET', `/outlets/${t.outletId}/stock`, { token: t.token })).json.find((s: any) => s.id === filter.id);
  assert.equal(stock.stockQty, 3); // 5 - 2 fitted
  const hist = (await api('GET', `/outlets/${t.outletId}/vehicles/${v.id}`, { token: t.token })).json;
  assert.equal(hist.jobs[0].status, 'delivered');
  assert.equal(hist.jobs[0].totalPaise, inv.json.totalPaise);
  // The vehicle can come back: a new job is allowed once the last one is delivered.
  assert.equal((await api('POST', `/outlets/${t.outletId}/jobs`, { token: t.token, body: { vehicleId: v.id } })).json.jobNo, 2);
});

test('cancelling an open job cancels its order and frees the vehicle', async () => {
  const t = await registerTenant();
  const v = await vehicle(t, 'GJ05XY9999');
  const job = (await api('POST', `/outlets/${t.outletId}/jobs`, { token: t.token, body: { vehicleId: v.id } })).json;
  const d = (await api('GET', `/outlets/${t.outletId}/jobs/${job.id}`, { token: t.token })).json;
  const c = await api('POST', `/outlets/${t.outletId}/orders/${d.job.orderId}/cancel`, { token: t.token, body: { reason: 'Customer took the car away' } });
  assert.equal(c.status, 200);
  assert.equal((await api('GET', `/outlets/${t.outletId}/jobs/${job.id}`, { token: t.token })).json.job.status, 'cancelled');
  assert.equal((await api('POST', `/outlets/${t.outletId}/jobs`, { token: t.token, body: { vehicleId: v.id } })).status, 201);
});
