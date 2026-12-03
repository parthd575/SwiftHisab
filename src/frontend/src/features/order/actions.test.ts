import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, effectScope, watch } from 'vue';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

/** A slow server holding one order with one line, and the order screen's own data layer in front of it. */
async function load() {
  vi.resetModules();
  localStorage.setItem('pos.at', JSON.stringify('at')); localStorage.setItem('pos.rt', JSON.stringify('rt'));
  localStorage.setItem('pos.me', JSON.stringify({ id: 'u1', role: 'cashier', outlets: [{ id: 'o1' }] }));
  const server = { qty: 1, writes: [] as string[] };
  const order = () => ({ id: 'ord1', status: 'open', items: [{ id: 'l1', qty: server.qty, status: 'pending', modifiers: [] }], invoices: [], payments: [] });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (init.method === 'PATCH') { await wait(15); server.qty = JSON.parse(init.body as string).qty; server.writes.push(`qty ${server.qty}`); return json({}); }
    if (init.method === 'POST') { await wait(5); server.writes.push(`${url.split('/').at(-1)} at qty ${server.qty}`); return json({ kots: [] }); }
    if (url.endsWith('/orders/ord1')) { const snapshot = order(); await wait(25); return json(snapshot); }
    return json({});
  }));
  const { useOrder } = await import('./actions.ts');
  const qc = new QueryClient();
  const app = createApp({}); app.use(VueQueryPlugin, { queryClient: qc });
  const o = app.runWithContext(() => effectScope().run(() => useOrder(() => 'ord1', { live: 20 }))!);
  await vi.waitFor(() => expect(o.order.data.value).toBeTruthy());
  const shown: number[] = [];
  watch(() => o.order.data.value!.items[0]!.qty, (q) => shown.push(q), { flush: 'sync' });
  const line = () => o.order.data.value!.items[0]!;
  const tap = async (step: number) => { o.setQty.mutate({ line: line(), qty: line().qty + step }); await wait(4); };
  return { o, server, shown, line, tap };
}

describe('tapping a quantity quickly', () => {
  beforeEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

  test('the number never jumps back and the last value is what gets saved', async () => {
    const { server, shown, line, tap } = await load();
    for (let i = 0; i < 12; i++) await tap(1);
    await wait(300);
    expect(shown).toEqual([...shown].sort((a, b) => a - b));
    expect(line().qty).toBe(13);
    expect(server.qty).toBe(13);
    expect(server.writes.length).toBeLessThan(12); // values already replaced by a newer tap are not sent
  });

  test('up and down in quick succession ends where the taps ended', async () => {
    const { server, line, tap } = await load();
    for (const step of [1, 1, 1, -1, 1, 1, -1, -1, 1]) await tap(step);
    await wait(300);
    expect(line().qty).toBe(4);
    expect(server.qty).toBe(4);
  });

  test('billing straight after tapping bills the final quantity', async () => {
    const { o, server, tap } = await load();
    for (let i = 0; i < 4; i++) await tap(1);
    o.bill.mutate({ hasUnsent: false, discountBps: 0, serviceCharge: false });
    await wait(300);
    expect(server.writes.at(-1)).toBe('invoice at qty 5');
  });
});
