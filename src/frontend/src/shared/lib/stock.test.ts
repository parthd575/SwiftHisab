import { expect, it } from 'vitest';
import { formatStock } from './stock.ts';

it('shows stock with one decimal and never more than there is', () => {
  expect([20.688, 95, 4.35, 2.3, 0.05].map(formatStock)).toEqual(['20.6', '95', '4.3', '2.3', '0.05']);
});
