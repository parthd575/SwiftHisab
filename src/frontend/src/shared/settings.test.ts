import { describe, expect, it } from 'vitest';
import { computeInvoice, DEFAULT_SETTINGS, mergeSettings } from '@pos/shared';

describe('mergeSettings', () => {
  it('fills missing keys from defaults and keeps stored overrides', () => {
    const s = mergeSettings({ print: { paperMm: 58 }, kitchen: { warnMin: 5 } });
    expect(s.print.paperMm).toBe(58);
    expect(s.print.footer).toBe(DEFAULT_SETTINGS.print.footer);
    expect(s.kitchen.warnMin).toBe(5);
    expect(s.kitchen.lateMin).toBe(DEFAULT_SETTINGS.kitchen.lateMin);
  });
  it('copes with empty or garbage stored values', () => {
    expect(mergeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(mergeSettings({})).toEqual(DEFAULT_SETTINGS);
  });
});

describe('round-off setting', () => {
  const lines = [{ id: 'a', name: 'a', qty: 1, unitPricePaise: 25000, gstRateBps: 500, hsnSac: '9963' }];
  it('rounds to the rupee by default and keeps exact paise when off', () => {
    expect(computeInvoice({ lines, pricesIncludeTax: false, taxMode: 'regular' }).totalPaise).toBe(26300);
    const exact = computeInvoice({ lines, pricesIncludeTax: false, taxMode: 'regular', roundOff: false });
    expect(exact.totalPaise).toBe(26250); expect(exact.roundOffPaise).toBe(0);
  });
});
