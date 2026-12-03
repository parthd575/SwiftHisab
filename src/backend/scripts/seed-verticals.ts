// Dev seed: one demo kirana store and one demo garage, created through the admin API (server must be running).
// Needs a platform admin first:  npm run admin:create -w @pos/backend -- admin@swifthisab.local "SwiftHisab Admin" admin-password-1
// Usage: node scripts/seed-verticals.ts [http://localhost:3000]
const base = `${process.argv[2] ?? 'http://localhost:3000'}/v1`;
const call = async (method: string, path: string, token?: string, body?: unknown) => {
  const r = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(`${method} ${path} ${r.status} ${JSON.stringify(j)}`), { status: r.status });
  return j;
};

const admin = await call('POST', '/admin/login', undefined, { email: process.env.ADMIN_EMAIL ?? 'admin@swifthisab.local', password: process.env.ADMIN_PASSWORD ?? 'admin-password-1' });

async function business(slug: string, name: string, type: 'kirana' | 'garage', email: string, outlet: Record<string, unknown>) {
  const password = 'demo-password-1';
  let created;
  try {
    created = await call('POST', '/admin/clients', admin.accessToken, { name, slug, businessType: type, owner: { name: 'Demo Owner', email } });
  } catch (e: any) {
    if (e.status !== 409) throw e;
    console.log(`${slug} already exists`); return null;
  }
  // The new business gets a temporary password; the demo owner changes it to the documented one.
  const session = await call('POST', '/auth/login', undefined, { email, password: created.owner.password });
  await call('POST', '/me/password', session.accessToken, { currentPassword: created.owner.password, newPassword: password });
  const reg = { tenantId: created.client.id, outletId: (await call('GET', '/me', session.accessToken)).outlets[0].id, accessToken: session.accessToken };
  await call('PATCH', `/outlets/${reg.outletId}`, reg.accessToken, outlet);
  const o = `/outlets/${reg.outletId}`, t = reg.accessToken;
  const post = (p: string, b: unknown) => call('POST', o + p, t, b);
  await call('POST', '/users', t, { name: 'Kabir (Cashier)', role: 'cashier', staffCode: 'K1', pin: '3333', outletIds: [reg.outletId] });
  await call('POST', '/users', t, { name: 'Mira (Manager)', role: 'manager', staffCode: 'M1', pin: '2222', outletIds: [reg.outletId] });
  return { o, t, post, reg };
}

// ------------------------------------------------------------ kirana
const k = await business('demo-kirana', 'Demo Kirana Store', 'kirana', 'kirana@pos.local', { name: 'Demo Kirana · Navrangpura', gstin: '24ABCDE1234F1Z5', address: 'Navrangpura, Ahmedabad' });
if (k) {
  await call('PATCH', k.o, k.t, { pricesIncludeTax: true });   // MRP-style prices include GST
  const grain = await k.post('/categories', { name: 'Grains & Pulses', names: { gu: 'અનાજ અને કઠોળ', hi: 'अनाज और दालें' } });
  const snack = await k.post('/categories', { name: 'Snacks', names: { gu: 'નાસ્તો', hi: 'नाश्ता' } });
  const home = await k.post('/categories', { name: 'Home care', names: { gu: 'ઘરની વસ્તુઓ', hi: 'घरेलू सामान' } });
  const items: [string, Record<string, string>, string, number, string, number, string?, number?, number?][] = [
    // name, names, category, price paise, unit, gst bps, barcode, opening stock, reorder level
    ['Basmati Rice', { gu: 'બાસમતી ચોખા', hi: 'बासमती चावल' }, grain.id, 9000, 'kg', 500, undefined, 40, 10],
    ['Toor Dal', { gu: 'તુવેર દાળ', hi: 'तुअर दाल' }, grain.id, 16000, 'kg', 500, undefined, 25, 8],
    ['Wheat Flour (Atta)', { gu: 'ઘઉંનો લોટ', hi: 'गेहूं का आटा' }, grain.id, 4200, 'kg', 0, undefined, 60, 15],
    ['Sugar', { gu: 'ખાંડ', hi: 'चीनी' }, grain.id, 4500, 'kg', 500, undefined, 30, 10],
    ['Parle-G 800g', {}, snack.id, 7500, 'pack', 1800, '8901719101234', 24, 6],
    ['Lays Classic 52g', {}, snack.id, 2000, 'pc', 1200, '8901491101837', 40, 10],
    ['Maggi Noodles 4-pack', {}, snack.id, 6000, 'pack', 1800, '8901058851946', 18, 6],
    ['Tata Tea Gold 250g', {}, grain.id, 11000, 'pack', 500, '8901052003401', 12, 4],
    ['Amul Butter 100g', {}, snack.id, 6200, 'pack', 1200, '8901262010019', 10, 5],
    ['Surf Excel 1kg', {}, home.id, 21000, 'pack', 1800, '8901030633845', 8, 3],
    ['Lux Soap', {}, home.id, 3500, 'pc', 1800, '8901030123456', 30, 8],
    ['Dettol Handwash', {}, home.id, 9900, 'pc', 1800, '8901396302312', 3, 4],
  ];
  for (const [name, names, categoryId, basePricePaise, unit, gstRateBps, barcode, stock, reorder] of items) {
    const it = await k.post('/items', { name, names, categoryId, basePricePaise, unit, gstRateBps, kind: 'product', hsnSac: '1006', stationId: null, ...(barcode ? { barcode } : {}), trackStock: true, reorderLevel: reorder, isFavourite: ['Basmati Rice', 'Sugar', 'Parle-G 800g'].includes(name) });
    await k.post('/stock/movements', { itemId: it.id, kind: 'opening', qty: stock });
  }
  for (const [name, phone] of [['Meena Ben', '9876500001'], ['Hitesh Bhai', '9876500002'], ['Sharda Ben', '9876500003']]) await k.post('/customers', { name, phone });
  console.log('seeded demo-kirana   owner kirana@pos.local / demo-password-1   staff K1 / 3333');
}

// ------------------------------------------------------------ garage
const g = await business('demo-garage', 'Demo Auto Garage', 'garage', 'garage@pos.local', { name: 'Demo Garage · Sarkhej', gstin: '24ABCDE1234F1Z5', address: 'Sarkhej-Gandhinagar Highway, Ahmedabad' });
if (g) {
  await call('PATCH', g.o, g.t, { pricesIncludeTax: false });
  const labour = await g.post('/categories', { name: 'Labour', names: { gu: 'મજૂરી', hi: 'मज़दूरी' } });
  const parts = await g.post('/categories', { name: 'Parts', names: { gu: 'પાર્ટ્સ', hi: 'पार्ट्स' } });
  const services: [string, number, string][] = [['General service', 150000, 'pc'], ['Oil change', 40000, 'pc'], ['Wheel alignment', 60000, 'hr'], ['AC service', 120000, 'pc'], ['Brake pad replacement (labour)', 80000, 'pc'], ['Diagnostics / scanning', 50000, 'pc']];
  for (const [name, basePricePaise, unit] of services) await g.post('/items', { name, categoryId: labour.id, basePricePaise, unit, gstRateBps: 1800, kind: 'service', hsnSac: '9987', stationId: null, isFavourite: name === 'General service' });
  const part: [string, number, number][] = [['Oil filter', 30000, 12], ['Engine oil 1L', 55000, 30], ['Brake pad set', 180000, 6], ['Air filter', 45000, 8], ['Wiper blade', 25000, 10], ['Spark plug', 35000, 16]];
  for (const [name, basePricePaise, qty] of part) {
    const it = await g.post('/items', { name, categoryId: parts.id, basePricePaise, unit: 'pc', gstRateBps: 1800, kind: 'part', hsnSac: '8708', stationId: null, trackStock: true, reorderLevel: 3, isFavourite: ['Oil filter', 'Engine oil 1L'].includes(name) });
    await g.post('/stock/movements', { itemId: it.id, kind: 'opening', qty });
  }
  const cars: [string, string, string, string, string, string][] = [['GJ01AB1234', 'Maruti', 'Swift', 'Kiran Shah', '9825012345', 'Brake noise, general service'], ['GJ01CD5678', 'Hyundai', 'i20', 'Ritu Desai', '9898012345', 'AC not cooling'], ['GJ27EF9012', 'Tata', 'Nexon', 'Amit Patel', '9879012345', 'Engine warning light']];
  for (const [regNo, make, model, name, phone, complaint] of cars) {
    const v = await g.post('/vehicles', { regNo, make, model, owner: { name, phone } });
    await g.post('/jobs', { vehicleId: v.id, odometerKm: 20000 + Math.floor(Math.random() * 40000), complaint });
  }
  console.log('seeded demo-garage   owner garage@pos.local / demo-password-1   staff K1 / 3333');
}
