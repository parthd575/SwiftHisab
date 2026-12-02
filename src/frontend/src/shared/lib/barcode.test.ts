import { describe, expect, it } from 'vitest';
import { findByBarcode, repeatGuard } from './barcode.ts';

describe('findByBarcode', () => {
  const items = [{ id: 'a', barcode: '8901030865278' }, { id: 'b', barcode: '036000291452' }, { id: 'c', barcode: null }];
  it('matches exactly', () => expect(findByBarcode(items, '8901030865278')?.id).toBe('a'));
  it('treats UPC-A and its EAN-13 form as the same code', () => {
    expect(findByBarcode(items, '0036000291452')?.id).toBe('b');
    expect(findByBarcode([{ barcode: '0036000291452' }], '036000291452')).toBeDefined();
  });
  it('finds nothing for an unknown code', () => expect(findByBarcode(items, '1234567890123')).toBeUndefined());
});

describe('repeatGuard', () => {
  it('counts a code once while it stays in view, and again after it has left', () => {
    const fresh = repeatGuard(1000);
    expect(fresh('x', 0)).toBe(true);
    expect(fresh('x', 800)).toBe(false);
    expect(fresh('x', 1600)).toBe(false);
    expect(fresh('y', 1700)).toBe(true);
    expect(fresh('x', 2700)).toBe(true);
  });
});
