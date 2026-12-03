import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, createStaff, registerTenant, seedOutlet } from './helpers.ts';

after(closeApp);

test('health endpoints respond', async () => {
  const { getApp } = await import('./helpers.ts');
  const app = await getApp();
  assert.equal((await app.inject('/health')).statusCode, 200);
  assert.equal((await app.inject('/v1/health')).statusCode, 200);
});

test('register -> /me returns owner and outlets', async () => {
  const t = await registerTenant();
  const me = await api('GET', '/me', { token: t.token });
  assert.equal(me.status, 200);
  assert.equal(me.json.role, 'owner');
  assert.equal(me.json.outlets.length, 1);
  assert.equal(me.json.passwordHash, undefined);
  assert.equal(me.json.businessType, 'restaurant'); // the platform admin sets this; self-registered businesses start as restaurants
  assert.equal(me.json.tenantSlug, t.slug); // lets a device remember the outlet code after an email login
});

test('unauthenticated and invalid tokens are rejected with problem+json', async () => {
  const r = await api('GET', '/me');
  assert.equal(r.status, 401);
  assert.equal(r.json.code, 'unauthorized');
  assert.equal((await api('GET', '/outlets', { token: 'garbage' })).status, 401);
});

test('duplicate slug and weak password are rejected', async () => {
  const t = await registerTenant();
  const dup = await api('POST', '/auth/register', { body: { tenantName: 'X Cafe', slug: t.slug, outlet: { name: 'o' }, owner: { name: 'n', email: 'other@example.com', password: 'long-enough-pass' } } });
  assert.equal(dup.status, 409);
  const weak = await api('POST', '/auth/register', { body: { tenantName: 'X Cafe', slug: 'weakpw-cafe', outlet: { name: 'o' }, owner: { name: 'n', email: 'w@example.com', password: 'short' } } });
  assert.equal(weak.status, 400);
});

test('email login works, wrong password does not', async () => {
  const t = await registerTenant();
  const ok = await api('POST', '/auth/login', { body: { email: t.email.toUpperCase(), password: t.password } });
  assert.equal(ok.status, 200);
  assert.ok(ok.json.accessToken && ok.json.refreshToken);
  const bad = await api('POST', '/auth/login', { body: { email: t.email, password: 'nope-nope-nope' } });
  assert.equal(bad.status, 401);
  assert.equal((await api('POST', '/auth/login', { body: { email: 'ghost@example.com', password: 'nope-nope-nope' } })).status, 401);
});

test('pin login locks the account after repeated failures', async () => {
  const t = await registerTenant();
  await createStaff(t, 'captain', 'C1', '4321');
  for (let i = 0; i < 5; i++) {
    const r = await api('POST', '/auth/pin-login', { body: { tenantSlug: t.slug, staffCode: 'C1', pin: '0000' } });
    assert.equal(r.status, 401);
  }
  const locked = await api('POST', '/auth/pin-login', { body: { tenantSlug: t.slug, staffCode: 'C1', pin: '4321' } });
  assert.equal(locked.status, 423);
});

test('refresh rotates tokens and replaying an old one revokes the session family', async () => {
  const t = await registerTenant();
  const r1 = await api('POST', '/auth/refresh', { body: { refreshToken: t.refreshToken } });
  assert.equal(r1.status, 200);
  const replay = await api('POST', '/auth/refresh', { body: { refreshToken: t.refreshToken } });
  assert.equal(replay.status, 401);
  const afterTheft = await api('POST', '/auth/refresh', { body: { refreshToken: r1.json.refreshToken } });
  assert.equal(afterTheft.status, 401);
});

test('tenants are isolated by row-level security', async () => {
  const a = await registerTenant();
  const b = await registerTenant();
  const peek = await api('GET', `/outlets/${a.outletId}`, { token: b.token });
  assert.equal(peek.status, 404);
  const list = await api('GET', '/outlets', { token: b.token });
  assert.equal(list.json.length, 1);
  assert.equal(list.json[0].id, b.outletId);
  const floors = await api('POST', `/outlets/${a.outletId}/floors`, { token: b.token, body: { name: 'Hack' } });
  assert.equal(floors.status, 404);
});

test('role guards: captain cannot manage users or outlet tax settings; manager cannot change tax mode', async () => {
  const t = await registerTenant();
  const captain = await createStaff(t, 'captain', 'C1');
  const manager = await createStaff(t, 'manager', 'M1');
  assert.equal((await api('GET', '/users', { token: captain })).status, 403);
  assert.equal((await api('GET', '/users', { token: manager })).status, 200);
  const patch = await api('PATCH', `/outlets/${t.outletId}`, { token: manager, body: { taxMode: 'composition' } });
  assert.equal(patch.status, 403);
  assert.equal(patch.json.code, 'owner_required');
  assert.equal((await api('PATCH', `/outlets/${t.outletId}`, { token: manager, body: { upiVpa: 'cafe@okbank' } })).status, 200);
  const promote = await api('POST', '/users', { token: manager, body: { name: 'Sneaky', role: 'manager', staffCode: 'M9', pin: '1111', outletIds: [] } });
  assert.equal(promote.status, 403);
});

test('staff only see outlets they are assigned to', async () => {
  const t = await registerTenant();
  const second = await api('POST', '/outlets', { token: t.token, body: { name: 'Second Outlet', invoicePrefix: 'B' } });
  assert.equal(second.status, 201);
  const captain = await createStaff(t, 'captain', 'C2');
  const list = await api('GET', '/outlets', { token: captain });
  assert.deepEqual(list.json.map((o: any) => o.id), [t.outletId]);
  assert.equal((await api('GET', `/outlets/${second.json.id}`, { token: captain })).status, 403);
});

test('service charge is off by default and GST/FSSAI formats are validated', async () => {
  const t = await registerTenant();
  const o = await api('GET', `/outlets/${t.outletId}`, { token: t.token });
  assert.equal(o.json.serviceChargeEnabled, false);
  assert.equal(o.json.fssaiNumber, '12345678901234');
  assert.equal((await api('PATCH', `/outlets/${t.outletId}`, { token: t.token, body: { gstin: 'BAD' } })).status, 400);
});

async function backdate(tenantId: string, interval: string, status = 'trial') {
  // The runtime role cannot edit tenants (by design); move the period with the migration/admin connection.
  const { default: pg } = await import('pg');
  const admin = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await admin.connect();
  await admin.query(`update tenants set subscription_ends_at = now() + interval '${interval}', subscription_status = $2 where id = $1`, [tenantId, status]);
  await admin.end();
  // In the product this is an admin change, which drops the cached subscription and profile; the shortcut here must do the same.
  const { invalidate } = await import('../lib/cache.ts');
  await invalidate(tenantId, 'sub', 'me');
}

test('subscription: starts as a 14-day trial, then 7 days of full-access grace, then view-only', async () => {
  const s = await seedOutlet();
  const get = async () => (await api('GET', '/subscription', { token: s.token })).json;
  const fresh = await get();
  assert.equal(fresh.plan, 'pro');
  assert.equal(fresh.status, 'trial');
  assert.ok(fresh.daysLeft >= 13 && fresh.daysLeft <= 14, `daysLeft ${fresh.daysLeft}`);
  assert.match(fresh.today, /^\d{4}-\d{2}-\d{2}$/); // dates come from the server

  await backdate(s.tenantId, '-1 day');
  const grace = await get();
  assert.equal(grace.status, 'grace');
  assert.equal(grace.readOnly, false);
  assert.ok(grace.graceDaysLeft >= 5 && grace.graceDaysLeft <= 6, `graceDaysLeft ${grace.graceDaysLeft}`);

  await backdate(s.tenantId, '-8 days');
  const over = await get();
  assert.equal(over.status, 'expired');
  assert.equal(over.readOnly, true);
  assert.equal(over.graceDaysLeft, 0);
});

test('grace keeps everything working; after it the account is view-only, not locked out', async () => {
  const s = await seedOutlet();
  const base = `/outlets/${s.outletId}`;
  const open = (table: number) => api('POST', `${base}/orders`, { token: s.token, body: { tableId: s.tableIds[table] } });

  await backdate(s.tenantId, '-3 days'); // inside the grace period
  assert.equal((await open(0)).status, 201);

  await backdate(s.tenantId, '-9 days'); // grace over
  const login = await api('POST', '/auth/login', { body: { email: s.email, password: s.password } });
  assert.equal(login.status, 200, 'signing in still works');
  const blocked = await open(1);
  assert.equal(blocked.status, 402);
  assert.equal(blocked.json.code, 'subscription_read_only');
  assert.equal((await api('GET', `${base}/tables`, { token: s.token })).status, 200, 'reading still works');
  assert.equal((await api('GET', `${base}/orders`, { token: s.token })).status, 200);
  assert.equal((await api('POST', '/auth/refresh', { body: { refreshToken: login.json.refreshToken } })).status, 200, 'refresh still works');
  assert.equal((await api('GET', '/subscription', { token: s.token })).status, 200);

  await backdate(s.tenantId, '30 days', 'active'); // renewed
  assert.equal((await open(1)).status, 201);
});
