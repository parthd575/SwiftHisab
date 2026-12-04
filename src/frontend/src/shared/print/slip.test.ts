import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@pos/shared';
import { slipStyle } from './slip.ts';

const print = DEFAULT_SETTINGS.print;
describe('slipStyle', () => {
  it('prints as before until a margin is set', () => {
    expect(slipStyle(print)).toEqual({ width: '72mm', padding: '2mm 0mm 2mm 0mm' });
  });
  it('uses each margin on its own side', () => {
    expect(slipStyle({ ...print, marginTop: 1, marginRight: 2, marginBottom: 3, marginLeft: 4 }).padding).toBe('1mm 2mm 3mm 4mm');
  });
  it('keeps room for the text on narrow paper and copes with an emptied field', () => {
    expect(slipStyle({ ...print, paperMm: 58, marginLeft: 8, marginRight: '' as never, marginTop: -5 })).toEqual({ width: '48mm', padding: '0mm 0mm 2mm 3mm' });
  });
});
