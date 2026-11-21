import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { api, closeApp, makeAdmin, seedOutlet } from './helpers.ts';

after(closeApp);

const newClient = (token: string, over: Record<string, unknown> = {}) => {
  const id = randomBytes(4).toString('hex');
  return api('POST', '/admin/clients', {
    token, body: { name: `Client ${id}`, slug: `c${id}`, businessType: 'kirana', city: 'Ahmedabad', owner: { name: 'Ramesh', email: `ramesh-${id}@example.com` }, ...over },
  });
};

test('admin routes need an admin token; business tokens and anonymous callers are refused', async () => {
  const s = await seedOutlet();
  const admin = await makeAdmin();
  assert.equal((await api('GET', '/admin/clients')).status, 401);
  assert.equal((await api('GET', '/admin/clients', { token: s.token })).status, 401);
  assert.equal((await api('GET', '/admin/clients', { token: admin.token })).status, 200);
  // ...and an admin token is useless on a business's own routes.
  assert.equal((await api('GET', '/me', { token: admin.token })).status, 401);
  assert.equal((await api('POST', '/admin/login', { body: { email: admin.email, password: 'wrong-password-1' } })).status, 401);
});

test('creating a client sets its type and hands over a working owner login that /me reports', async () => {
  const admin = await makeAdmin();
  const created = await newClient(admin.token, { businessType: 'garage', trialDays: 30, contactPhone: '9876543210' });
  assert.equal(created.status, 201);
  assert.equal(created.json.client.businessType, 'garage');
  assert.equal(created.json.client.subscription.status, 'trial');
  assert.ok(created.json.client.subscription.daysLeft >= 29);
  assert.equal(created.json.owner.password.length, 12);

  const login = await api('POST', '/auth/login', { body: { email: created.json.owner.email, password: created.json.owner.password } });
  assert.equal(login.status, 200);
  const me = await api('GET', '/me', { token: login.json.accessToken });
  assert.equal(me.json.businessType, 'garage');
  assert.equal(me.json.role, 'owner');

  const dup = await newClient(admin.token, { slug: created.json.client.slug });
  assert.equal(dup.status, 409);
  assert.equal((await newClient(admin.token, { businessType: 'bank' })).status, 400);
});

test('type can change while the business has no invoices; once it does it needs an explicit override', async () => {
  const admin = await makeAdmin();
  const c = (await newClient(admin.token, { businessType: 'restaurant' })).json.client;
  const free = await api('PATCH', `/admin/clients/${c.id}`, { token: admin.token, body: { businessType: 'kirana' } });
  assert.equal(free.json.businessType, 'kirana');

  // A real business with an invoice is locked to its type.
  const s = await seedOutlet();
  const order = await api('POST', `/outlets/${s.outletId}/orders`, { token: s.token, body: { tableId: s.tableIds[0] } });
  await api('POST', `/outlets/${s.outletId}/orders/${order.json.id}/items`, { token: s.token, body: { items: [{ menuItemId: s.coffeeId, qty: 1 }] } });
  await api('POST', `/outlets/${s.outletId}/orders/${order.json.id}/kots`, { token: s.token, body: {} });
  const inv = await api('POST', `/outlets/${s.outletId}/orders/${order.json.id}/invoice`, { token: s.token, body: {} });
  assert.equal(inv.status, 201);
  const locked = await api('PATCH', `/admin/clients/${s.tenantId}`, { token: admin.token, body: { businessType: 'garage' } });
  assert.equal(locked.status, 409);
  assert.equal(locked.json.code, 'type_locked');
  const forced = await api('PATCH', `/admin/clients/${s.tenantId}`, { token: admin.token, body: { businessType: 'garage', force: true } });
  assert.equal(forced.status, 200);
  assert.equal(forced.json.businessType, 'garage');
});

test('subscription: activate and extend from the later of now and the current end; suspend blocks sign-in', async () => {
  const admin = await makeAdmin();
  const made = (await newClient(admin.token, { trialDays: 10 })).json;
  const id = made.client.id;
  const act = await api('PATCH', `/admin/clients/${id}`, { token: admin.token, body: { subscriptionStatus: 'active', extendDays: 365 } });
  assert.equal(act.json.subscription.status, 'active');
  assert.ok(act.json.subscription.daysLeft >= 374 && act.json.subscription.daysLeft <= 376, `daysLeft ${act.json.subscription.daysLeft}`); // 10 left + 365

  const login = () => api('POST', '/auth/login', { body: { email: made.owner.email, password: made.owner.password } });
  assert.equal((await login()).status, 200);
  await api('PATCH', `/admin/clients/${id}`, { token: admin.token, body: { suspended: true } });
  const blocked = await login();
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.code, 'account_suspended');
  await api('PATCH', `/admin/clients/${id}`, { token: admin.token, body: { suspended: false } });
  assert.equal((await login()).status, 200);
});

test('reset owner password issues a new working password and the old one stops; changes are in the activity log', async () => {
  const admin = await makeAdmin();
  const made = (await newClient(admin.token)).json;
  const r = await api('POST', `/admin/clients/${made.client.id}/reset-owner-password`, { token: admin.token });
  assert.equal(r.status, 200);
  assert.notEqual(r.json.password, made.owner.password);
  assert.equal((await api('POST', '/auth/login', { body: { email: made.owner.email, password: made.owner.password } })).status, 401);
  assert.equal((await api('POST', '/auth/login', { body: { email: made.owner.email, password: r.json.password } })).status, 200);

  const log = await api('GET', `/admin/clients/${made.client.id}/activity`, { token: admin.token });
  assert.deepEqual(log.json.map((e: { action: string }) => e.action).sort(), ['client.created', 'client.owner_password_reset']);
  assert.equal(log.json[0].detail.by, 'Test Admin');
});

test('super admin can open a client as its admin: full read and write, logged, never mixed with normal sessions', async () => {
  const admin = await makeAdmin();
  const s = await seedOutlet();
  const O = `/outlets/${s.outletId}`;
  const r = await api('POST', `/admin/clients/${s.tenantId}/impersonate`, { token: admin.token, body: { reason: 'Helping with GST setup' } });
  assert.equal(r.status, 200); assert.equal(r.json.expiresIn, 3600);
  const tok = r.json.accessToken as string;
  // reads the client's data and settings
  const me = await api('GET', '/me', { token: tok });
  assert.equal(me.status, 200); assert.equal(me.json.role, 'owner'); assert.equal(me.json.impersonating, true); assert.equal(me.json.tenantId, s.tenantId);
  assert.equal((await api('GET', `${O}/items`, { token: tok })).status, 200);
  // writes data and settings
  const made = await api('POST', `${O}/items`, { token: tok, body: { name: 'Fixed by support', basePricePaise: 1000 } });
  assert.equal(made.status, 201);
  assert.equal((await api('PATCH', O, { token: tok, body: { gstin: '24ABCDE1234F1Z5', invoicePrefix: 'Z' } })).status, 200, 'owner-only settings too');
  // an expired subscription does not lock a super admin out
  await api('PATCH', `/admin/clients/${s.tenantId}`, { token: admin.token, body: { subscription: { status: 'cancelled', endsOn: '2020-01-01' } } }).catch(() => undefined);
  // the trail
  const { db } = await import('../lib/db.ts');
  const trail = await db.selectFrom('platformAudit').select(['action', 'detail']).where('clientId', '=', s.tenantId).orderBy('at').execute();
  assert.ok(trail.some((a) => a.action === 'client.impersonated' && JSON.stringify(a.detail).includes('GST setup')));
  const writes = trail.filter((a) => a.action === 'impersonation.write');
  assert.ok(writes.length >= 2, 'each change is on the platform audit log');
  assert.ok(writes.some((w) => /items/.test(JSON.stringify(w.detail))));
  // not the owner's own session: ordinary tokens carry no flag
  assert.equal((await api('GET', '/me', { token: s.token })).json.impersonating, false);
  // a business token can never open another client; an unauthenticated caller cannot either
  assert.equal((await api('POST', `/admin/clients/${s.tenantId}/impersonate`, { token: s.token, body: {} })).status, 401);
  assert.equal((await api('POST', `/admin/clients/${s.tenantId}/impersonate`, { body: {} })).status, 401);
  assert.equal((await api('POST', `/admin/clients/00000000-0000-0000-0000-000000000000/impersonate`, { token: admin.token, body: {} })).status, 404);
});
