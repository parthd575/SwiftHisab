import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, createStaff, seedOutlet, type Seeded } from './helpers.ts';

after(closeApp);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const patch = (s: Seeded, body: object, token = s.token) => api('PATCH', `/outlets/${s.outletId}`, { token, body });

test('print and kitchen settings merge instead of replacing, and are validated', async () => {
  const s = await seedOutlet();
  const first = await patch(s, { settings: { print: { paperMm: 58, header: 'Welcome' } } });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  const second = await patch(s, { settings: { print: { footer: 'Come again' }, kitchen: { warnMin: 5 } } });
  assert.equal(second.json.settings.print.paperMm, 58);            // kept from the first patch
  assert.equal(second.json.settings.print.header, 'Welcome');
  assert.equal(second.json.settings.print.footer, 'Come again');
  assert.equal(second.json.settings.kitchen.warnMin, 5);
  assert.equal((await patch(s, { settings: { print: { paperMm: 70 } } })).status, 400);
  assert.equal((await patch(s, { settings: { print: { marginLeft: 4 } } })).json.settings.print.marginLeft, 4);
  assert.equal((await patch(s, { settings: { print: { marginLeft: 9 } } })).status, 400);
  assert.equal((await patch(s, { settings: { kitchen: { warnMin: 0 } } })).status, 400);
});

test('logo accepts small images only and can be removed; phone is validated', async () => {
  const s = await seedOutlet();
  assert.equal((await patch(s, { logo: PNG, phone: '+91 98765 43210' })).json.logo, PNG);
  assert.equal((await patch(s, { logo: 'data:text/html;base64,PHNjcmlwdD4=' })).status, 400);
  assert.equal((await patch(s, { logo: `data:image/png;base64,${'A'.repeat(400_001)}` })).status, 400);
  assert.equal((await patch(s, { phone: 'call me' })).status, 400);
  assert.equal((await patch(s, { removeLogo: true })).json.logo, null);
});

test('GST defaults and rounding are owner-only, while profile and print stay with managers', async () => {
  const s = await seedOutlet();
  const manager = await createStaff(s, 'manager', 'M1');
  assert.equal((await patch(s, { defaultGstBps: 1800 }, manager)).json.code, 'owner_required');
  assert.equal((await patch(s, { roundOff: false }, manager)).json.code, 'owner_required');
  assert.equal((await patch(s, { phone: '9876543210', settings: { print: { copies: 2 } } }, manager)).status, 200);
  const owner = await patch(s, { defaultGstBps: 1800, roundOff: false });
  assert.equal(owner.json.defaultGstBps, 1800);
  assert.equal((await patch(s, { defaultGstBps: 700 })).status, 400);
});

test('with round-off disabled, the bill total is exact to the paisa', async () => {
  const s = await seedOutlet();
  await patch(s, { roundOff: false });
  const o = await api('POST', `/outlets/${s.outletId}/orders`, { token: s.token, body: { tableId: s.tableIds[0] } });
  await api('POST', `/outlets/${s.outletId}/orders/${o.json.id}/items`, { token: s.token, body: { items: [{ menuItemId: s.paneerId, qty: 1 }] } });
  const inv = await api('POST', `/outlets/${s.outletId}/orders/${o.json.id}/invoice`, { token: s.token, body: {} });
  assert.equal(inv.json.totalPaise, 26250);          // 250.00 + 5% GST = 262.50, not rounded to 263
  assert.equal(inv.json.roundOffPaise, 0);
});

test('bulk GST changes all items or one category, is audited, and is owner-only', async () => {
  const s = await seedOutlet();
  const manager = await createStaff(s, 'manager', 'M1');
  const b = `/outlets/${s.outletId}`;
  assert.equal((await api('POST', `${b}/items/bulk-gst`, { token: manager, body: { gstRateBps: 1800 } })).status, 403);
  const all = await api('POST', `${b}/items/bulk-gst`, { token: s.token, body: { gstRateBps: 1200 } });
  assert.equal(all.json.updated, 3);
  const items = await api('GET', `${b}/items`, { token: s.token });
  assert.ok(items.json.every((i: any) => i.gstRateBps === 1200));
  const cats = await api('GET', `${b}/categories`, { token: s.token });
  const one = await api('POST', `${b}/items/bulk-gst`, { token: s.token, body: { gstRateBps: 0, categoryId: cats.json[0].id } });
  assert.equal(one.json.updated, 3);
  const audit = await api('GET', `${b}/audit?action=catalog.bulk_gst`, { token: s.token });
  assert.equal(audit.json.length, 2);
});

test('first print is the original; later prints are watermarked reprints and count as exceptions', async () => {
  const s = await seedOutlet();
  const captain = await createStaff(s, 'captain', 'C1');
  const o = await api('POST', `/outlets/${s.outletId}/orders`, { token: s.token, body: { tableId: s.tableIds[0] } });
  await api('POST', `/outlets/${s.outletId}/orders/${o.json.id}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 1 }] } });
  const inv = await api('POST', `/outlets/${s.outletId}/orders/${o.json.id}/invoice`, { token: s.token, body: {} });
  const url = `/outlets/${s.outletId}/invoices/${inv.json.id}/reprint`;
  const first = await api('POST', url, { token: captain });                 // any role may print a bill
  assert.equal(first.json.copyNumber, 1);
  assert.equal(first.json.watermark, null);
  const again = await api('POST', url, { token: s.token });
  assert.equal(again.json.copyNumber, 2);
  assert.equal(again.json.watermark, 'DUPLICATE');
  const close = await api('GET', `/outlets/${s.outletId}/reports/daily-close`, { token: s.token });
  assert.equal(close.json.exceptions.counts['invoice.reprinted'], 1);       // the original print is not an exception
});
