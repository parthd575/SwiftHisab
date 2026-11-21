import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, makeAdmin, registerTenant, seedOutlet, type Seeded } from './helpers.ts';

after(closeApp);

/** A paid / unpaid / credited bill, so every status exists. */
async function bill(s: Seeded, table: number, o: { pay?: number | 'full'; method?: string; customerId?: string; discount?: object } = {}) {
  const O = `/outlets/${s.outletId}`;
  const ord = (await api('POST', `${O}/orders`, { token: s.token, body: { tableId: s.tableIds[table], pax: 2, ...(o.customerId ? { customerId: o.customerId } : {}) } })).json;
  await api('POST', `${O}/orders/${ord.id}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 2 }] } });
  const inv = (await api('POST', `${O}/orders/${ord.id}/invoice`, { token: s.token, body: o.discount ? { discount: o.discount } : {} })).json;
  if (o.pay) await api('POST', `${O}/orders/${ord.id}/payments`, { token: s.token, body: { method: o.method ?? 'cash', amountPaise: o.pay === 'full' ? inv.totalPaise : o.pay } });
  return { orderId: ord.id as string, inv };
}

test('history lists every bill with its payment status, filters it, pages through it and opens one read-only', async () => {
  const s = await seedOutlet();
  const O = `/outlets/${s.outletId}`;
  const cust = (await api('POST', `${O}/customers`, { token: s.token, body: { name: 'Meena Ben', phone: '9876500123' } })).json;
  const paid = await bill(s, 0, { pay: 'full', method: 'upi', customerId: cust.id });
  const part = await bill(s, 1, { pay: 5000 });
  const unpaid = await bill(s, 2);
  const credited = await bill(s, 0, {});
  await api('POST', `${O}/invoices/${credited.inv.id}/credit-note`, { token: s.token, body: { reason: 'wrong order', mode: 'cancel' } });

  const list = async (qs = '') => (await api('GET', `${O}/history/invoices${qs}`, { token: s.token })).json;
  const all = await list();
  const status = (id: string) => all.rows.find((r: any) => r.id === id)?.status;
  assert.equal(status(paid.inv.id), 'paid'); assert.equal(status(part.inv.id), 'partial');
  assert.equal(status(unpaid.inv.id), 'unpaid'); assert.equal(status(credited.inv.id), 'credited');
  assert.ok(!all.rows.some((r: any) => r.documentType === 'credit_note'), 'credit notes are hidden unless asked for');
  assert.equal(all.summary.bills, 3, 'a credited bill does not count as sales');
  assert.equal(all.summary.totalPaise, paid.inv.totalPaise + part.inv.totalPaise + unpaid.inv.totalPaise);

  assert.deepEqual((await list('?status=unpaid')).rows.map((r: any) => r.id), [unpaid.inv.id]);
  assert.deepEqual((await list('?method=upi')).rows.map((r: any) => r.id), [paid.inv.id]);
  assert.deepEqual((await list('?q=meena')).rows.map((r: any) => r.id), [paid.inv.id]);
  assert.deepEqual((await list('?q=987650')).rows.map((r: any) => r.id), [paid.inv.id]);
  assert.deepEqual((await list(`?q=${paid.inv.number}`)).rows.map((r: any) => r.id), [paid.inv.id]);
  assert.deepEqual((await list(`?customerId=${cust.id}`)).rows.map((r: any) => r.id), [paid.inv.id]);
  assert.ok((await list('?type=all')).rows.some((r: any) => r.documentType === 'credit_note'));
  assert.equal((await list('?status=credit_note')).rows.length, 1);
  assert.equal((await list('?from=2000-01-01&to=2000-01-02')).rows.length, 0);
  assert.equal((await list('?minPaise=99999999')).rows.length, 0);

  // keyset paging: pages join up with no gaps or repeats
  const p1 = await list('?limit=3'); assert.equal(p1.rows.length, 3); assert.ok(p1.nextCursor);
  const p2 = await list(`?limit=3&cursor=${p1.nextCursor}`);
  assert.equal(p2.rows.length, 1); assert.equal(p2.nextCursor, null);
  assert.equal(new Set([...p1.rows, ...p2.rows].map((r: any) => r.id)).size, 4);

  // read-only detail
  const d = (await api('GET', `${O}/history/invoices/${part.inv.id}`, { token: s.token })).json;
  assert.equal(d.invoice.number, part.inv.number); assert.equal(d.paidPaise, 5000);
  assert.equal(d.balancePaise, part.inv.totalPaise - 5000); assert.equal(d.current, true);
  assert.equal(d.order.items.length, 1);
  const dc = (await api('GET', `${O}/history/invoices/${credited.inv.id}`, { token: s.token })).json;
  assert.equal(dc.current, false); assert.equal(dc.balancePaise, null); assert.equal(dc.related[0].documentType, 'credit_note');
  assert.equal((await api('GET', `${O}/history/invoices/${paid.inv.id}`, { token: (await registerTenant()).token })).status, 404, 'another business cannot see it');
  assert.equal((await api('GET', `${O}/history/invoices`)).status, 401);
});

test('history of a customer: visits, spend and what they owe', async () => {
  const s = await seedOutlet();
  const O = `/outlets/${s.outletId}`;
  const cust = (await api('POST', `${O}/customers`, { token: s.token, body: { name: 'Hitesh', phone: '9876500777' } })).json;
  const a = await bill(s, 0, { pay: 'full', customerId: cust.id });
  const b = await bill(s, 1, { pay: 'full', method: 'credit', customerId: cust.id });
  const h = (await api('GET', `${O}/history/customers/${cust.id}`, { token: s.token })).json;
  assert.equal(h.stats.visits, 2); assert.equal(h.stats.spentPaise, a.inv.totalPaise + b.inv.totalPaise);
  assert.equal(h.customer.balancePaise, b.inv.totalPaise, 'the credit bill is what they owe');
  assert.equal(h.invoices.length, 2);
});

test('garage: job history with bill status, vehicle history with lifetime spend', async () => {
  const t = await registerTenant();
  const admin = await makeAdmin();
  await api('PATCH', `/admin/clients/${t.tenantId}`, { token: admin.token, body: { businessType: 'garage' } });
  const O = `/outlets/${t.outletId}`;
  const svc = (await api('POST', `${O}/items`, { token: t.token, body: { name: 'General service', kind: 'service', basePricePaise: 150000, gstRateBps: 1800, hsnSac: '9987' } })).json;
  const veh = (await api('POST', `${O}/vehicles`, { token: t.token, body: { regNo: 'GJ05AB1234', make: 'Honda', model: 'City', owner: { name: 'Ramesh', phone: '9825011111' } } })).json;
  const mk = async (km: number, complaint: string, pay: boolean) => {
    const job = (await api('POST', `${O}/jobs`, { token: t.token, body: { vehicleId: veh.id, odometerKm: km, complaint } })).json;
    await api('POST', `${O}/orders/${job.orderId}/items`, { token: t.token, body: { items: [{ menuItemId: svc.id, qty: 1 }] } });
    const inv = (await api('POST', `${O}/orders/${job.orderId}/invoice`, { token: t.token, body: {} })).json;
    if (pay) await api('POST', `${O}/orders/${job.orderId}/payments`, { token: t.token, body: { method: 'cash', amountPaise: inv.totalPaise } });
    return { job, inv };
  };
  const one = await mk(10000, 'Service due', true);
  const two = await mk(15000, 'AC not cooling', false);

  const jobs = (await api('GET', `${O}/history/jobs`, { token: t.token })).json;
  assert.equal(jobs.rows.length, 2);
  const j1 = jobs.rows.find((j: any) => j.id === one.job.id), j2 = jobs.rows.find((j: any) => j.id === two.job.id);
  assert.equal(j1.status, 'delivered'); assert.equal(j1.billStatus, 'paid'); assert.equal(j1.totalPaise, one.inv.totalPaise);
  assert.equal(j2.billStatus, 'unpaid'); assert.equal(j2.regNo, 'GJ05AB1234');
  assert.equal((await api('GET', `${O}/history/jobs?bill=unpaid`, { token: t.token })).json.rows.length, 1);
  assert.equal((await api('GET', `${O}/history/jobs?q=gj05`, { token: t.token })).json.rows.length, 2);
  assert.equal((await api('GET', `${O}/history/jobs?q=ac%20not`, { token: t.token })).json.rows.length, 0, 'search is on vehicle and owner, not free text');
  assert.equal((await api('GET', `${O}/history/jobs?status=delivered`, { token: t.token })).json.rows.length, 1);

  const jd = (await api('GET', `${O}/history/jobs/${one.job.id}`, { token: t.token })).json;
  assert.equal(jd.job.jobNo, one.job.jobNo); assert.equal(jd.order.items[0].name, 'General service'); assert.equal(jd.balancePaise, 0);

  const vh = (await api('GET', `${O}/history/vehicles/${veh.id}`, { token: t.token })).json;
  assert.equal(vh.stats.visits, 2); assert.equal(vh.stats.spentPaise, one.inv.totalPaise + two.inv.totalPaise); assert.equal(vh.stats.lastOdometerKm, 15000);
  const ch = (await api('GET', `${O}/history/customers/${veh.customerId}`, { token: t.token })).json;
  assert.equal(ch.vehicles.length, 1); assert.equal(ch.jobs.length, 2);
});
