import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, createStaff, makeAdmin, registerTenant, type Tenant } from './helpers.ts';

after(closeApp);
const setType = async (t: Tenant, businessType: string) => assert.equal((await api('PATCH', `/admin/clients/${t.tenantId}`, { token: (await makeAdmin()).token, body: { businessType } })).status, 200);

test('kirana: stock is always tracked, and selling more than is on the shelf is refused unless the owner allows it', async () => {
  const t = await registerTenant();
  await setType(t, 'kirana');
  const O = `/outlets/${t.outletId}`;
  const mk = (b: object) => api('POST', `${O}/items`, { token: t.token, body: { kind: 'product', unit: 'pc', basePricePaise: 1000, gstRateBps: 0, hsnSac: '1006', ...b } });
  const soap = (await mk({ name: 'Soap', trackStock: false })).json;
  assert.equal(soap.trackStock, true, 'tracking is forced on for kirana products');
  assert.equal((await api('PATCH', `${O}/items/${soap.id}`, { token: t.token, body: { trackStock: false } })).json.trackStock, true, 'and cannot be switched off');
  await api('POST', `${O}/stock/movements`, { token: t.token, body: { itemId: soap.id, kind: 'opening', qty: 3 } });

  const order = (await api('POST', `${O}/orders`, { token: t.token, body: { channel: 'counter' } })).json;
  const add = (qty: number) => api('POST', `${O}/orders/${order.id}/items`, { token: t.token, body: { items: [{ menuItemId: soap.id, qty }] } });
  const ok = await add(2);
  assert.equal(ok.status, 201);
  const over = await add(2);
  assert.equal(over.status, 409); assert.equal(over.json.code, 'out_of_stock'); assert.match(over.json.detail, /only 3 pc/);
  const line = ok.json.items[0].id;
  const resize = (qty: number) => api('PATCH', `${O}/orders/${order.id}/items/${line}`, { token: t.token, body: { qty } });
  assert.equal((await resize(3)).status, 200, 'resizing counts the line once, not twice');
  assert.equal((await resize(4)).status, 409);

  // managers cannot change the rule; the owner can, and then the sale goes through
  const mgr = await createStaff(t, 'manager', 'M7');
  assert.equal((await api('PATCH', O, { token: mgr, body: { allowNegativeStock: true } })).status, 403);
  assert.equal((await api('PATCH', O, { token: t.token, body: { allowNegativeStock: true } })).json.allowNegativeStock, true);
  assert.equal((await resize(4)).status, 200);
  assert.equal((await add(5)).status, 201);
});

test('restaurants and garages are not affected by the kirana stock rule', async () => {
  const t = await registerTenant();
  const O = `/outlets/${t.outletId}`;
  const item = (await api('POST', `${O}/items`, { token: t.token, body: { name: 'Tea', basePricePaise: 1000, trackStock: true } })).json;
  const order = (await api('POST', `${O}/orders`, { token: t.token, body: { channel: 'takeaway' } })).json;
  assert.equal((await api('POST', `${O}/orders/${order.id}/items`, { token: t.token, body: { items: [{ menuItemId: item.id, qty: 5 }] } })).status, 201);
});

test('licence documents: owner uploads GST / FSSAI certificates, bytes are checked, managers can view but not change', async () => {
  const t = await registerTenant();
  const mgr = await createStaff(t, 'manager', 'M8');
  const url = `/outlets/${t.outletId}/documents`;
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const body = (b: Buffer, mime = 'image/png') => ({ filename: 'gst.png', mime, data: b.toString('base64') });
  assert.equal((await api('PUT', `${url}/gst`, { token: mgr, body: body(png) })).status, 403);
  assert.equal((await api('PUT', `${url}/gst`, { token: t.token, body: body(Buffer.from('not an image bytes')) })).status, 422, 'fake image refused');
  assert.equal((await api('PUT', `${url}/gst`, { token: t.token, body: { ...body(Buffer.from('%PDF-1.4 x')), mime: 'image/png' } })).status, 422, 'type must match the bytes');
  const saved = await api('PUT', `${url}/gst`, { token: t.token, body: body(png) });
  assert.equal(saved.status, 200); assert.equal(saved.json.kind, 'gst');
  assert.equal((await api('PUT', `${url}/fssai`, { token: t.token, body: { filename: 'f.pdf', mime: 'application/pdf', data: Buffer.from('%PDF-1.4 hello').toString('base64') } })).status, 200);
  const list = (await api('GET', url, { token: mgr })).json;
  assert.deepEqual(list.map((d: any) => d.kind), ['fssai', 'gst']);
  const app = await (await import('./helpers.ts')).getApp();
  const file = await app.inject({ method: 'GET', url: `/v1${url}/gst/file`, headers: { authorization: `Bearer ${mgr}` } });
  assert.equal(file.statusCode, 200); assert.equal(file.headers['content-type'], 'image/png'); assert.deepEqual(file.rawPayload, png);
  assert.equal((await api('PUT', `${url}/gst`, { token: t.token, body: { ...body(png), filename: 'new.png' } })).status, 200, 'replace in place');
  assert.equal((await api('GET', url, { token: mgr })).json.length, 2);
  assert.equal((await api('DELETE', `${url}/gst`, { token: mgr })).status, 403);
  assert.equal((await api('DELETE', `${url}/gst`, { token: t.token })).status, 204);
  assert.equal((await api('DELETE', `${url}/gst`, { token: t.token })).status, 404);
});
