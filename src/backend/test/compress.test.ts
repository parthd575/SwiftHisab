import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { closeApp, getApp, seedOutlet } from './helpers.ts';

after(closeApp);

test('large JSON responses are gzipped when the client accepts it, and still decode to the same body', async () => {
  const s = await seedOutlet();
  const app = await getApp();
  const url = `/v1/outlets/${s.outletId}/menu`;
  const auth = { authorization: `Bearer ${s.token}` };
  const plain = await app.inject({ method: 'GET', url, headers: { ...auth, 'accept-encoding': 'identity' } });
  const zipped = await app.inject({ method: 'GET', url, headers: { ...auth, 'accept-encoding': 'gzip' } });
  assert.equal(plain.statusCode, 200);
  assert.equal(plain.headers['content-encoding'], undefined);
  if (plain.rawPayload.length >= 1024) {
    assert.equal(zipped.headers['content-encoding'], 'gzip');
    assert.ok(zipped.rawPayload.length < plain.rawPayload.length);
    const strip = (t: string) => ({ ...JSON.parse(t), generatedAt: null });
    assert.deepEqual(strip(gunzipSync(zipped.rawPayload).toString()), strip(plain.body));
  }
});

test('tiny responses are left alone', async () => {
  const s = await seedOutlet();
  const app = await getApp();
  const res = await app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: `Bearer ${s.token}`, 'accept-encoding': 'gzip' } });
  assert.equal(res.statusCode, 200);
  if (res.rawPayload.length < 1024) assert.equal(res.headers['content-encoding'], undefined);
});
