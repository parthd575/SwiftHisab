import { randomBytes } from 'node:crypto';
import { buildApp, type App } from '../app.ts';

let instance: App | undefined;
export async function getApp(): Promise<App> {
  instance ??= await buildApp();
  await instance.ready();
  return instance;
}
export async function closeApp() {
  await instance?.close(); const { db } = await import('../lib/db.ts'); await db.destroy(); instance = undefined;
  const { closeCache } = await import('../lib/cache.ts'); await closeCache();   // an open Redis connection would keep the test process alive
}

export interface Res<T = any> { status: number; json: T; headers: Record<string, any> }

export async function api<T = any>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string,
  opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<Res<T>> {
  const app = await getApp();
  const res = await app.inject({
    method, url: `/v1${url}`,
    headers: { ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}), ...opts.headers },
    ...(opts.body !== undefined ? { payload: opts.body as object } : {}),
  });
  let json: any = null;
  try { json = res.body ? JSON.parse(res.body) : null; } catch { json = res.body; }
  return { status: res.statusCode, json, headers: res.headers };
}

export interface Tenant { tenantId: string; outletId: string; ownerId: string; token: string; refreshToken: string; email: string; password: string; slug: string }

export async function registerTenant(overrides: Record<string, unknown> = {}): Promise<Tenant> {
  const id = randomBytes(4).toString('hex');
  const slug = `t${id}`;
  const email = `owner-${id}@example.com`;
  const password = 'correct-horse-battery';
  // There is no public sign-up: a business is created the way the super admin creates one, then its owner signs in.
  const { createBusiness } = await import('../modules/auth/provision.ts');
  const { hashSecret } = await import('../lib/password.ts');
  await getApp();
  const made = await createBusiness({ tenantName: `Test Cafe ${id}`, slug, outlet: { name: 'Main Outlet', gstin: '24ABCDE1234F1Z5', fssaiNumber: '12345678901234', ...overrides }, owner: { name: 'Owner', email, passwordHash: await hashSecret(password) } }, null);
  // An address of its own, so the per-minute sign-in limit is not shared between the businesses a test file creates.
  const r = await api('POST', '/auth/login', { headers: { 'cf-connecting-ip': `test-${id}` }, body: { email, password } });
  if (r.status !== 200) throw new Error(`owner sign-in failed: ${JSON.stringify(r.json)}`);
  return { tenantId: made.tenantId, outletId: made.outletId, ownerId: made.ownerId, token: r.json.accessToken, refreshToken: r.json.refreshToken, email, password, slug };
}

export async function createStaff(t: Tenant, role: 'manager' | 'cashier' | 'captain', staffCode: string, pin = '1234'): Promise<string> {
  const c = await api('POST', '/users', { token: t.token, body: { name: `${role} ${staffCode}`, role, staffCode, pin, outletIds: [t.outletId] } });
  if (c.status !== 201) throw new Error(`createStaff failed: ${JSON.stringify(c.json)}`);
  const l = await api('POST', '/auth/pin-login', { body: { tenantSlug: t.slug, staffCode, pin } });
  if (l.status !== 200) throw new Error(`pin login failed: ${JSON.stringify(l.json)}`);
  return l.json.accessToken;
}

export interface Seeded extends Tenant {
  floorId: string; tableIds: string[]; kitchenId: string; baristaId: string;
  paneerId: string; coffeeId: string; pizzaId: string; jainId: string; cheeseId: string; sizeGroupId: string; toppingGroupId: string;
}

/** Floor with 3 tables, 2 stations, and a small menu incl. a Jain/dietary + add-on modifier setup. */
export async function seedOutlet(overrides: Record<string, unknown> = {}): Promise<Seeded> {
  const t = await registerTenant(overrides);
  const base = `/outlets/${t.outletId}`;
  const post = async (path: string, body: unknown) => {
    const r = await api('POST', `${base}${path}`, { token: t.token, body });
    if (r.status !== 201) throw new Error(`${path} failed: ${r.status} ${JSON.stringify(r.json)}`);
    return r.json;
  };
  const floor = await post('/floors', { name: 'Indoor' });
  const tables = [];
  for (const n of ['T1', 'T2', 'T3']) tables.push(await post('/tables', { floorId: floor.id, name: n, seats: 4 }));
  const kitchen = await post('/stations', { name: 'Main Kitchen' });
  const barista = await post('/stations', { name: 'Barista' });
  const cat = await post('/categories', { name: 'Mains' });
  const dietary = await post('/modifier-groups', { name: 'Dietary', kind: 'dietary', minSelect: 0, maxSelect: 2, modifiers: [{ name: 'Jain', names: { gu: 'જૈન' } }, { name: 'No Onion' }] });
  const toppings = await post('/modifier-groups', { name: 'Extras', kind: 'addon', minSelect: 0, maxSelect: 3, modifiers: [{ name: 'Extra Cheese', priceDeltaPaise: 4000 }] });
  const paneer = await post('/items', { name: 'Paneer Tikka', categoryId: cat.id, stationId: kitchen.id, basePricePaise: 25000, vegType: 'veg', modifierGroupIds: [dietary.id] });
  const coffee = await post('/items', { name: 'Cold Coffee', categoryId: cat.id, stationId: barista.id, basePricePaise: 15000 });
  const pizza = await post('/items', { name: 'Margherita Pizza', categoryId: cat.id, stationId: kitchen.id, basePricePaise: 30000, modifierGroupIds: [dietary.id, toppings.id] });
  return {
    ...t, floorId: floor.id, tableIds: tables.map((x) => x.id), kitchenId: kitchen.id, baristaId: barista.id,
    paneerId: paneer.id, coffeeId: coffee.id, pizzaId: pizza.id, jainId: dietary.modifiers[0].id, cheeseId: toppings.modifiers[0].id,
    sizeGroupId: dietary.id, toppingGroupId: toppings.id,
  };
}

/** Platform admins are created out-of-band (the runtime role cannot insert them), exactly like the real bootstrap script. */
export async function makeAdmin(): Promise<{ token: string; email: string; password: string }> {
  const { default: pg } = await import('pg');
  const { hashSecret } = await import('../lib/password.ts');
  const { uuidv7 } = await import('@pos/shared');
  const id = randomBytes(4).toString('hex'), email = `admin-${id}@swifthisab.test`, password = 'admin-password-123';
  const c = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await c.connect();
  await c.query('insert into platform_admins (id, name, email, password_hash) values ($1, $2, $3, $4)', [uuidv7(), 'Test Admin', email, await hashSecret(password)]);
  await c.end();
  const r = await api('POST', '/admin/login', { body: { email, password } });
  if (r.status !== 200) throw new Error(`admin login failed: ${JSON.stringify(r.json)}`);
  return { token: r.json.accessToken, email, password };
}
