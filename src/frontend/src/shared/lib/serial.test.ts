import { describe, expect, it } from 'vitest';
import { serial } from './serial.ts';

describe('serial', () => {
  it('runs writes for one key strictly in order, even when earlier ones are slower', async () => {
    const log: number[] = [];
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    await Promise.all([30, 5, 1].map((ms, i) => serial('order-1', async () => { await wait(ms); log.push(i); })));
    expect(log).toEqual([0, 1, 2]);
  });
  it('keeps going after a failed write', async () => {
    const a = serial('k', () => Promise.reject(new Error('boom')));
    const b = serial('k', async () => 'ok');
    await expect(a).rejects.toThrow('boom');
    await expect(b).resolves.toBe('ok');
  });
  it('sends only the newest of back-to-back value writes, but keeps both when something came between', async () => {
    const sent: string[] = [];
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const w = (name: string, tag?: string) => serial('t', async () => { await wait(2); sent.push(name); }, tag);
    await Promise.all([w('first'), w('a=2', 'a'), w('a=3', 'a'), w('send to kitchen'), w('a=4', 'a'), w('b=1', 'b'), w('a=5', 'a')]);
    expect(sent).toEqual(['first', 'a=3', 'send to kitchen', 'a=4', 'b=1', 'a=5']);
  });
});
