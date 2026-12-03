import { describe, expect, it } from 'vitest';
import { hueOf, deptStyle } from './department.ts';

describe('category key colours', () => {
  const cats = Array.from({ length: 10 }, (_, i) => ({ id: `c${i}` }));
  it('gives neighbouring categories different colours and keeps them stable', () => {
    expect(new Set(cats.slice(0, 8).map((c) => hueOf(cats, c.id))).size).toBe(8);
    expect(hueOf(cats, 'c8')).toBe(hueOf(cats, 'c0'));
  });
  it('leaves items without a category plain', () => {
    expect(hueOf(cats, null)).toBeUndefined(); expect(deptStyle(undefined)).toEqual({ '--c': 0.02 });
  });
});
