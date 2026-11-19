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
});
