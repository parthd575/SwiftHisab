import { beforeEach, describe, expect, test, vi } from 'vitest';
import { QueryClient } from '@tanstack/vue-query';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ITEMS = '/outlets/o1/orders/ord1/items';

/** Fresh module state per test (outbox, backoff), with a signed-in session so the sync engine runs. */
async function load() {
  vi.resetModules();
  localStorage.setItem('pos.rt', JSON.stringify('rt')); localStorage.setItem('pos.me', JSON.stringify({ id: 'u1', role: 'cashier', outlets: [{ id: 'o1' }] }));
  const [{ api, ApiError, QUEUED }, ob, sync, { net }, { canQueue }] = await Promise.all([
    import('../api/client.ts'), import('./outbox.ts'), import('./sync.ts'), import('./state.ts'), import('./policy.ts'),
  ]);
  return { api, ApiError, QUEUED, ob, sync, net, canQueue, qc: new QueryClient() };
}

describe('offline outbox', () => {
  beforeEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

  test('only writes with device-made ids are queueable', async () => {
    const { canQueue } = await load();
    expect(canQueue('POST', '/outlets/o1/orders')).toBe(true);
    expect(canQueue('POST', ITEMS)).toBe(true);
    expect(canQueue('POST', '/outlets/o1/orders/ord1/invoice')).toBe(true);
    expect(canQueue('POST', '/outlets/o1/orders/ord1/payments')).toBe(true);
    expect(canQueue('POST', '/outlets/o1/customers')).toBe(true);
    expect(canQueue('POST', '/outlets/o1/orders/ord1/payments/upi-qr')).toBe(false);
    expect(canQueue('GET', ITEMS)).toBe(false);
  });

  test('a write with no connection is saved, reported as done, and kept in order', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const { api, QUEUED, ob, net } = await load();
    expect(await api('POST', ITEMS, { body: { n: 1 }, key: 'key-0001-aaaa' })).toBe(QUEUED);
    await api('POST', ITEMS, { body: { n: 2 }, key: 'key-0002-bbbb' });
    await api('POST', ITEMS, { body: { n: 2 }, key: 'key-0002-bbbb' }); // same tap twice: one record
    expect(ob.outbox.items.map((i) => i.key)).toEqual(['key-0001-aaaa', 'key-0002-bbbb']);
    expect(net.online).toBe(false);
  });

  test('a write that cannot be queued still fails loudly when offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const { api } = await load();
    await expect(api('POST', '/outlets/o1/orders/ord1/payments/upi-qr', { body: {}, key: 'key-0003-cccc' })).rejects.toMatchObject({ status: 0 });
  });

  test('replay sends everything in order with the original keys, then empties the queue', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetchMock);
    const { api, ob, sync, qc } = await load();
    await api('POST', ITEMS, { body: { n: 1 }, key: 'key-0001-aaaa' }); await api('POST', ITEMS, { body: { n: 2 }, key: 'key-0002-bbbb' });
    fetchMock.mockReset(); fetchMock.mockImplementation(async () => json(200, {}));
    await sync.syncNow(qc);
    expect(fetchMock.mock.calls.map((c) => (c[1] as RequestInit).headers as Record<string, string>).map((h) => h['idempotency-key']).filter(Boolean)).toEqual(['key-0001-aaaa', 'key-0002-bbbb']);
    expect(ob.outbox.items).toHaveLength(0);
  });

  test('a refusal is parked for a person, a server error is retried, neither is lost', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetchMock);
    const { api, ob, sync, qc } = await load();
    await api('POST', ITEMS, { body: {}, key: 'key-0001-aaaa' }); await api('POST', ITEMS, { body: {}, key: 'key-0002-bbbb' });
    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(json(409, { code: 'conflict', detail: 'Order already paid' })).mockResolvedValueOnce(json(500, { code: 'error', detail: 'boom' }));
    await sync.syncNow(qc);
    expect(ob.outbox.items.map((i) => i.status)).toEqual(['failed', 'pending']);
    expect(ob.outbox.items[0]!.error).toBe('Order already paid');
  });

  test('a refused write does not leave its optimistic copy on screen: the screens are refreshed from the server', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetchMock);
    const { api, ob, sync, qc } = await load();
    const key = ['o', 'o1', 'customers', '/customers'];
    qc.setQueryData(key, [{ id: 'ghost', name: 'Meena Ben', phone: '9876500123' }]);      // what the offline create showed
    await api('POST', '/outlets/o1/customers', { body: { id: 'ghost', name: 'Meena Ben', phone: '9876500123' }, key: 'key-0003-cccc' });
    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(json(409, { code: 'conflict', detail: 'A customer with this phone already exists' }));
    await sync.syncNow(qc);
    expect(ob.outbox.items.map((i) => i.status)).toEqual(['failed']);
    expect(qc.getQueryState(key)?.isInvalidated).toBe(true);                                 // refetched (when shown) instead of kept
  });
});
