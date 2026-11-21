import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, closeApp, createStaff, seedOutlet } from './helpers.ts';
import { config } from '../lib/config.ts';

after(closeApp);
const cfg = config as { anthropicApiKey?: string };

test('translate suggests Gujarati and Hindi names through the Claude API, and reports when it is not set up', async () => {
  const s = await seedOutlet();
  const cashier = await createStaff(s, 'cashier', 'C9');
  const url = `/outlets/${s.outletId}/translate`;
  const realFetch = globalThis.fetch;
  try {
    cfg.anthropicApiKey = undefined;
    assert.equal((await api('POST', url, { token: s.token, body: { text: 'Milk' } })).status, 503);

    cfg.anthropicApiKey = 'test-key';
    let calls = 0; let seen: any;
    globalThis.fetch = (async (_u: any, init: any) => { calls++; seen = JSON.parse(init.body); return new Response(JSON.stringify({ content: [{ type: 'text', text: 'Sure: {"gu":"દૂધ","hi":"दूध"}' }] }), { status: 200 }); }) as typeof fetch;
    const r = await api('POST', url, { token: s.token, body: { text: 'Milk' } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.names, { gu: 'દૂધ', hi: 'दूध' });
    assert.equal(seen.model, config.translateModel);
    await api('POST', url, { token: s.token, body: { text: 'milk' } });
    assert.equal(calls, 1, 'repeat names come from memory');

    globalThis.fetch = (async () => new Response('{}', { status: 500 })) as typeof fetch;
    assert.equal((await api('POST', url, { token: s.token, body: { text: 'Soap' } })).status, 502);
    assert.equal((await api('POST', url, { token: cashier, body: { text: 'Soap' } })).status, 403, 'managers and above only');
    assert.equal((await api('POST', url, { token: s.token, body: { text: '' } })).status, 400);
  } finally { globalThis.fetch = realFetch; cfg.anthropicApiKey = undefined; }
});
