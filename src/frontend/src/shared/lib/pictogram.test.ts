import { Coffee, CupSoda, Milk, Package, Popcorn, Soup, Wheat, Wrench } from 'lucide-vue-next';
import { describe, expect, it } from 'vitest';
import { pictogram } from './pictogram.ts';

describe('product pictures', () => {
  it('reads the name first, then the category, then the kind', () => {
    expect(pictogram('Masala Chai')).toBe(Coffee); expect(pictogram('Cold Coffee')).toBe(CupSoda); expect(pictogram('Maggi Noodles 4-pack')).toBe(Soup); expect(pictogram('Basmati Rice')).toBe(Wheat);
    expect(pictogram('Item 12', 'Dairy')).toBe(Milk); expect(pictogram('Item 12', null, 'service')).toBe(Wrench); expect(pictogram('Item 12')).toBe(Package);
  });
  it('does not match inside other words', () => { expect(pictogram('Steam iron')).toBe(Package); expect(pictogram('Lays Classic 52g')).toBe(Popcorn); });
});
