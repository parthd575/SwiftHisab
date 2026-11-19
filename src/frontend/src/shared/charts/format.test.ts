import { describe, expect, it } from 'vitest';
import { compactMoney, delta, niceScale } from './format.ts';

describe('niceScale', () => {
  it('rounds the axis up to clean ticks that cover the max', () => {
    const s = niceScale(37_600_00);
    expect(s.ticks[0]).toBe(0); expect(s.max).toBeGreaterThanOrEqual(37_600_00);
    expect(new Set(s.ticks.slice(1).map((t, i) => t - s.ticks[i]!)).size).toBe(1); // evenly spaced
  });
  it('handles empty data', () => expect(niceScale(0)).toEqual({ max: 1, ticks: [0, 1] }));
});

describe('delta', () => {
  it('signs and classifies change', () => {
    expect(delta(110, 100)).toEqual({ pct: 10, dir: 'up' });
    expect(delta(90, 100).dir).toBe('down');
    expect(delta(100, 100).dir).toBe('flat');
  });
  it('has no percentage when there is no previous period', () => {
    expect(delta(50, 0)).toEqual({ pct: null, dir: 'up' });
    expect(delta(0, 0)).toEqual({ pct: null, dir: 'flat' });
  });
});

describe('compactMoney', () => { it('uses Indian units', () => { expect(compactMoney(100_000_00)).toContain('L'); expect(compactMoney(12_000_00)).toContain('K'); }); });
