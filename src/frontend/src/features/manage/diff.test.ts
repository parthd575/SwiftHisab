import { describe, expect, it } from 'vitest';
import { changed, diffModifiers } from './diff.ts';
import { parseRupees } from '@pos/shared';

describe('changed', () => {
  it('returns only fields that differ', () => {
    expect(changed({ name: 'A', gstin: '24ABCDE1234F1Z5', taxMode: 'regular' }, { name: 'B', gstin: '24ABCDE1234F1Z5', taxMode: 'regular' })).toEqual({ name: 'A' });
  });
  it('treats blank-vs-null as unchanged and never sends blanks', () => {
    expect(changed({ gstin: '', upiVpa: '' }, { gstin: null, upiVpa: 'a@b' })).toEqual({});
  });
  it('detects boolean and number changes', () => {
    expect(changed({ serviceChargeEnabled: true, serviceChargeBps: 1000 }, { serviceChargeEnabled: false, serviceChargeBps: 1000 })).toEqual({ serviceChargeEnabled: true });
  });
});

describe('diffModifiers', () => {
  const orig = [{ id: 'a', name: 'Jain', priceDeltaPaise: 0 }, { id: 'b', name: 'Cheese', priceDeltaPaise: 4000 }, { id: 'c', name: 'Butter', priceDeltaPaise: 2000 }];
  it('creates, updates and removes the minimum', () => {
    const d = diffModifiers(orig, [{ id: 'a', name: 'Jain', price: '0' }, { id: 'b', name: 'Extra cheese', price: '40' }, { name: 'Mayo', price: '15.50' }]);
    expect(d.create).toEqual([{ name: 'Mayo', priceDeltaPaise: 1550 }]);
    expect(d.update).toEqual([{ id: 'b', body: { name: 'Extra cheese', priceDeltaPaise: 4000 } }]);
    expect(d.remove).toEqual(['c']);
  });
  it('ignores empty new rows', () => expect(diffModifiers(orig, orig.map((o) => ({ id: o.id, name: o.name, price: String(o.priceDeltaPaise / 100) })).concat([{ name: '  ', price: '' } as never])).create).toEqual([]));
});

describe('parseRupees', () => {
  it('parses valid amounts', () => { expect(parseRupees('250')).toBe(25000); expect(parseRupees('₹1,250.5')).toBe(125050); expect(parseRupees('0.99')).toBe(99); });
  it('rejects invalid ones', () => { for (const bad of ['', 'abc', '-5', '1.234', '1..2']) expect(parseRupees(bad)).toBeNull(); });
});
