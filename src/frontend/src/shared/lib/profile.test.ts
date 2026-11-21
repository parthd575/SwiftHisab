import { beforeEach, describe, expect, it } from 'vitest';
import type { Me } from '../api/types.ts';
import { session } from './session.ts';
import { businessType, homePath } from './profile.ts';
import { navItems, settingsDigit } from '../../app/nav.ts';
import { stockState } from '../../features/stock/stock.ts';

const as = (t: Me['businessType']) => { session.me = { businessType: t, id: 'u', name: 'N', role: 'owner', tenantId: 't', tenantSlug: 's', outlets: [] }; };
const paths = () => navItems.value.map((n) => n.to);

describe('business type profile', () => {
  beforeEach(() => { session.me = null; });
  it('defaults to restaurant before sign-in', () => { expect(businessType()).toBe('restaurant'); expect(homePath()).toBe('/floor'); });
  it('each type lands on its own home screen', () => {
    as('kirana'); expect(homePath()).toBe('/sell');
    as('garage'); expect(homePath()).toBe('/jobs');
  });
  it('restaurants keep tables and kitchen; shops and garages never see them', () => {
    as('restaurant'); expect(paths()).toEqual(['/floor', '/counter', '/kitchen', '/dashboard', '/history', '/reports', '/manage/menu', '/vendors', '/manage/staff']);
    as('kirana'); expect(paths()).toEqual(['/sell', '/customers', '/dashboard', '/history', '/reports', '/manage/products', '/stock', '/vendors', '/manage/staff']);
    as('garage'); expect(paths()).toEqual(['/jobs', '/vehicles', '/customers', '/dashboard', '/history', '/reports', '/manage/products', '/stock', '/vendors', '/manage/staff']);
  });
  it('Alt+number always matches what is on screen: 1..n in order, settings next', () => {
    as('garage'); expect(navItems.value.map((n) => n.digit)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '']); expect(settingsDigit.value).toBe('');   // only Alt+1..9 exist
    as('restaurant'); expect(navItems.value.map((n) => n.digit)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  });
});

describe('stockState', () => {
  it('flags out, low and ok; untracked items are never flagged', () => {
    expect(stockState({ trackStock: true, stockQty: 0, reorderLevel: 5 })).toBe('out');
    expect(stockState({ trackStock: true, stockQty: -2, reorderLevel: null })).toBe('out');
    expect(stockState({ trackStock: true, stockQty: 5, reorderLevel: 5 })).toBe('low');
    expect(stockState({ trackStock: true, stockQty: 6, reorderLevel: 5 })).toBe('ok');
    expect(stockState({ trackStock: false, stockQty: 0, reorderLevel: 5 })).toBe('ok');
  });
});
