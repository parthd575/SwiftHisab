import { describe, expect, it } from 'vitest';
import { comboOf, keyTokens, rank } from './keys.ts';
import { step } from './roving.ts';

const ev = (o: Partial<KeyboardEvent>) => ({ key: '', code: '', altKey: false, ctrlKey: false, metaKey: false, ...o });

describe('comboOf', () => {
  it('reads the physical key with Alt, so Mac Option+1 ("¡") and non-Latin layouts still match', () => {
    expect(comboOf(ev({ altKey: true, key: '¡', code: 'Digit1' }))).toBe('alt+1');
    expect(comboOf(ev({ altKey: true, key: 'ß', code: 'KeyB' }))).toBe('alt+b');
    expect(comboOf(ev({ altKey: true, key: 'Enter', code: 'NumpadEnter' }))).toBe('alt+enter');
  });
  it('reads the character without Alt, so "/" and "?" work on any layout', () => {
    expect(comboOf(ev({ key: '?' }))).toBe('?');
    expect(comboOf(ev({ key: '/' }))).toBe('/');
    expect(comboOf(ev({ key: 'Escape' }))).toBe('escape');
  });
  it('treats Cmd like Ctrl', () => { expect(comboOf(ev({ metaKey: true, key: 'Enter' }))).toBe('ctrl+enter'); });
});

describe('keyTokens', () => {
  it('splits into chips', () => { expect(keyTokens('ctrl+enter')).toHaveLength(2); expect(keyTokens('/')).toEqual(['/']); expect(keyTokens('escape')).toEqual(['Esc']); });
});

describe('rank', () => {
  const items = ['Masala Chai', 'Chai Latte', 'Paneer Tikka', 'Cold Coffee'];
  it('keeps order with no query', () => { expect(rank(items, '  ', (s) => s)).toEqual(items); });
  it('requires every word and drops the rest', () => { expect(rank(items, 'chai', (s) => s)).toEqual(['Chai Latte', 'Masala Chai']); expect(rank(items, 'zzz', (s) => s)).toEqual([]); });
  it('puts prefix matches before word-start matches and mid-word last', () => {
    expect(rank(['Iced Tea', 'Tea', 'Steak'], 'tea', (s) => s)).toEqual(['Tea', 'Iced Tea', 'Steak']);
    expect(rank(items, 'pa ti', (s) => s)[0]).toBe('Paneer Tikka');
  });
});

describe('step (arrow-key focus)', () => {
  // 3 columns x 2 rows, 100x50 cells.
  const cell = (c: number, r: number) => ({ getBoundingClientRect: () => ({ left: c * 110, top: r * 60, width: 100, height: 50 }) }) as unknown as HTMLElement;
  const grid = [cell(0, 0), cell(1, 0), cell(2, 0), cell(0, 1), cell(1, 1), cell(2, 1)];
  it('moves in all four directions', () => {
    expect(step(grid[1]!, grid, 'ArrowRight')).toBe(grid[2]);
    expect(step(grid[1]!, grid, 'ArrowLeft')).toBe(grid[0]);
    expect(step(grid[1]!, grid, 'ArrowDown')).toBe(grid[4]);
    expect(step(grid[4]!, grid, 'ArrowUp')).toBe(grid[1]);
  });
  it('wraps sideways to the neighbouring row, but stops at the top and bottom edges', () => {
    expect(step(grid[2]!, grid, 'ArrowRight')).toBe(grid[3]);
    expect(step(grid[0]!, grid, 'ArrowUp')).toBeNull();
    expect(step(grid[4]!, grid, 'ArrowDown')).toBeNull();
  });
  it('Home and End jump to the ends', () => { expect(step(grid[4]!, grid, 'Home')).toBe(grid[0]); expect(step(grid[1]!, grid, 'End')).toBe(grid[5]); });
});

describe('rank: fuzzy', () => {
  const menu = ['Paneer Tikka', 'Masala Chai', 'Cold Coffee', 'Hara Bhara Kebab', 'Dal Khichdi', 'Margherita Pizza'];
  const hit = (q: string) => rank(menu, q, (s) => s);
  it('forgives typos, missing and doubled letters', () => {
    expect(hit('panner')[0]).toBe('Paneer Tikka');
    expect(hit('masla')[0]).toBe('Masala Chai');
    expect(hit('cofee')[0]).toBe('Cold Coffee');
    expect(hit('margarita')[0]).toBe('Margherita Pizza');
  });
  it('treats swapped letters as one mistake', () => { expect(hit('chia')[0]).toBe('Masala Chai'); });
  it('accepts abbreviations', () => { expect(hit('pnr')[0]).toBe('Paneer Tikka'); expect(hit('khichdi')).toEqual(['Dal Khichdi']); });
  it('exact matches outrank fuzzy ones and nonsense matches nothing', () => {
    expect(rank(['Chia Pudding', 'Chai'], 'chai', (s) => s)[0]).toBe('Chai');
    expect(hit('qwxz')).toEqual([]);
    expect(hit('cx')).toEqual([]); // two letters is too short to guess at typos
  });
  it('works for Gujarati and Hindi spellings', () => { expect(rank(['પનીર ટિક્કા', 'ચા'], 'પનીર', (s) => s)).toEqual(['પનીર ટિક્કા']); });
});

it('rank: a whole-word typo outranks a partial-word one', () => {
  expect(rank(['Chicken Wings', 'Masala Chai'], 'chia', (s) => s)).toEqual(['Masala Chai', 'Chicken Wings']);
});

describe('comboOf: back navigation', () => {
  it('Cmd+Left (Mac) and Alt+Left (Windows) become distinct combos', () => {
    expect(comboOf(ev({ metaKey: true, key: 'ArrowLeft', code: 'ArrowLeft' }))).toBe('ctrl+arrowleft');
    expect(comboOf(ev({ altKey: true, key: 'ArrowLeft', code: 'ArrowLeft' }))).toBe('alt+arrowleft');
  });
});
