import { describe, expect, it } from 'vitest';
import { jainDefaults, missingRequired, signature, unitPrice } from './model.ts';
import type { MenuItem, ModifierGroup } from '../../shared/api/types.ts';

const mod = (id: string, groupId: string, name: string, delta = 0) => ({ id, groupId, name, names: {}, priceDeltaPaise: delta });
const dietary: ModifierGroup = { id: 'g1', name: 'Dietary', kind: 'dietary', minSelect: 0, maxSelect: 2, modifiers: [mod('m1', 'g1', 'Jain'), mod('m2', 'g1', 'No Onion')] };
const size: ModifierGroup = { id: 'g2', name: 'Size', kind: 'variant', minSelect: 1, maxSelect: 1, modifiers: [mod('m3', 'g2', 'Large', 5000)] };
const item = (groups: string[]): MenuItem => ({ id: 'i1', name: 'X', names: {}, basePricePaise: 10000, gstRateBps: 500, hsnSac: '9963', vegType: 'veg', isAvailable: true, stationId: null, categoryId: null, modifierGroupIds: groups, isFavourite: false, kind: 'dish', unit: 'pc', barcode: null, mrpPaise: null, purchasePricePaise: null, trackStock: false, stockQty: 0, reorderLevel: null });

describe('order model', () => {
  it('Jain table preselects only the Jain modifier of dietary groups', () => {
    expect(jainDefaults(item(['g1', 'g2']), [dietary, size]).map((m) => m.id)).toEqual(['m1']);
    expect(jainDefaults(item([]), [dietary, size])).toEqual([]);
  });
  it('flags required groups that still need a choice', () => {
    expect(missingRequired(item(['g2']), [size], [])).toBe(true);
    expect(missingRequired(item(['g2']), [size], [size.modifiers[0]!])).toBe(false);
    expect(missingRequired(item(['g1']), [dietary], [])).toBe(false);
  });
  it('prices include modifier deltas', () => expect(unitPrice(item(['g2']), [size.modifiers[0]!])).toBe(15000));
  it('signature ignores modifier order so identical taps merge', () => {
    expect(signature('i1', ['b', 'a'], null)).toBe(signature('i1', ['a', 'b'], null));
    expect(signature('i1', ['a'], 'less oil')).not.toBe(signature('i1', ['a'], null));
  });
});
