// Dev seed: creates the demo cafe through the admin API (server must be running, and a platform admin must exist: npm run admin:create).
// Usage: node scripts/seed.ts [http://localhost:3000]
const base = `${process.argv[2] ?? 'http://localhost:3000'}/v1`;
const call = async (method: string, path: string, token?: string, body?: unknown) => {
  const r = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(`${method} ${path} ${r.status} ${JSON.stringify(j)}`), { status: r.status });
  return j;
};

const owner = { email: 'demo@pos.local', password: 'demo-password-1' };
const admin = await call('POST', '/admin/login', undefined, { email: process.env.ADMIN_EMAIL ?? 'admin@swifthisab.local', password: process.env.ADMIN_PASSWORD ?? 'admin-password-1' });
let created;
try {
  created = await call('POST', '/admin/clients', admin.accessToken, {
    name: 'Demo Cafe', slug: 'demo', businessType: 'restaurant', gstin: '24ABCDE1234F1Z5', owner: { name: 'Demo Owner', email: owner.email },
  });
} catch (e: any) {
  if (e.status !== 409) throw e;
  console.log('demo tenant already exists'); process.exit(0);
}
// The new business gets a temporary password; the demo owner changes it to the documented one.
const session = await call('POST', '/auth/login', undefined, { email: owner.email, password: created.owner.password });
await call('POST', '/me/password', session.accessToken, { currentPassword: created.owner.password, newPassword: owner.password });
const outletId = (await call('GET', '/me', session.accessToken)).outlets[0].id;
const auth = { accessToken: session.accessToken, outletId };
const t = auth.accessToken, o = `/outlets/${auth.outletId}`;
const post = (p: string, b: unknown) => call('POST', o + p, t, b);
await call('PATCH', o, t, { name: 'Demo Cafe · SBR', fssaiNumber: '12345678901234', address: 'Sindhu Bhavan Road, Ahmedabad', upiVpa: 'democafe@okaxis' });

const indoor = await post('/floors', { name: 'Indoor' });
const garden = await post('/floors', { name: 'Garden' });
for (let i = 1; i <= 6; i++) await post('/tables', { floorId: indoor.id, name: `T${i}`, seats: i % 2 ? 4 : 2 });
for (let i = 1; i <= 3; i++) await post('/tables', { floorId: garden.id, name: `G${i}`, seats: 6 });
const kitchen = await post('/stations', { name: 'Kitchen' });
const bar = await post('/stations', { name: 'Barista' });
const [starters, mains, drinks] = await Promise.all([
  post('/categories', { name: 'Starters', names: { gu: 'સ્ટાર્ટર', hi: 'स्टार्टर' }, sort: 1 }),
  post('/categories', { name: 'Mains', names: { gu: 'મુખ્ય વાનગી', hi: 'मुख्य भोजन' }, sort: 2 }),
  post('/categories', { name: 'Drinks', names: { gu: 'પીણાં', hi: 'पेय' }, sort: 3 }),
]);
const diet = await post('/modifier-groups', { name: 'Dietary', kind: 'dietary', minSelect: 0, maxSelect: 2, modifiers: [
  { name: 'Jain', names: { gu: 'જૈન', hi: 'जैन' } }, { name: 'No Onion' }, { name: 'Swaminarayan' }, { name: 'Extra Spicy' }] });
const extras = await post('/modifier-groups', { name: 'Extras', kind: 'addon', minSelect: 0, maxSelect: 3, modifiers: [{ name: 'Extra Cheese', priceDeltaPaise: 4000 }, { name: 'Butter', priceDeltaPaise: 2000 }] });
const size = await post('/modifier-groups', { name: 'Size', kind: 'variant', minSelect: 1, maxSelect: 1, modifiers: [{ name: 'Regular' }, { name: 'Large', priceDeltaPaise: 5000 }] });
const items: [string, Record<string, string>, string, number, string, string, string[]?][] = [
  ['Paneer Tikka', { gu: 'પનીર ટિક્કા', hi: 'पनीर टिक्का' }, starters.id, 26000, kitchen.id, 'veg', [diet.id]],
  ['Hara Bhara Kebab', { gu: 'હરા ભરા કબાબ' }, starters.id, 22000, kitchen.id, 'veg', [diet.id]],
  ['Crispy Corn', {}, starters.id, 18000, kitchen.id, 'veg', [diet.id, extras.id]],
  ['Chicken Wings', {}, starters.id, 29000, kitchen.id, 'non_veg'],
  ['Margherita Pizza', { gu: 'માર્ગેરિટા પિઝા' }, mains.id, 32000, kitchen.id, 'veg', [diet.id, extras.id]],
  ['Pav Bhaji', { gu: 'પાવ ભાજી', hi: 'पाव भाजी' }, mains.id, 20000, kitchen.id, 'veg', [diet.id, extras.id]],
  ['Dal Khichdi', { gu: 'દાળ ખીચડી' }, mains.id, 19000, kitchen.id, 'veg', [diet.id]],
  ['Egg Bhurji Pav', {}, mains.id, 17000, kitchen.id, 'egg'],
  ['Cold Coffee', { gu: 'કોલ્ડ કોફી' }, drinks.id, 15000, bar.id, 'veg', [size.id]],
  ['Masala Chai', { gu: 'મસાલા ચા', hi: 'मसाला चाय' }, drinks.id, 6000, bar.id, 'veg'],
  ['Virgin Mojito', {}, drinks.id, 16000, bar.id, 'veg'],
  ['Fresh Lime Soda', {}, drinks.id, 9000, bar.id, 'veg'],
];
for (const [name, names, categoryId, basePricePaise, stationId, vegType, modifierGroupIds] of items) {
  await post('/items', { name, names, categoryId, basePricePaise, stationId, vegType, modifierGroupIds: modifierGroupIds ?? [] });
}
for (const [name, role, staffCode, pin] of [['Mira (Manager)', 'manager', 'M1', '2222'], ['Kabir (Cashier)', 'cashier', 'K1', '3333'], ['Chirag (Captain)', 'captain', 'C1', '1111']] as const) {
  await call('POST', '/users', t, { name, role, staffCode, pin, outletIds: [auth.outletId] });
}
console.log('seeded: outlet code "demo" · staff C1/1111 (captain), K1/3333 (cashier), M1/2222 (manager) · owner demo@pos.local / demo-password-1');
