import { describe, expect, it } from 'vitest';
import { formatAge } from './clock.ts';

describe('formatAge', () => {
  it('keeps short timers in minutes and long ones readable', () => {
    expect(formatAge(0)).toBe('0 min'); expect(formatAge(45)).toBe('45 min');
    expect(formatAge(503)).toBe('8h 23m'); expect(formatAge(120)).toBe('2h');
    expect(formatAge(1440)).toBe('1d'); expect(formatAge(19120)).toBe('13d 6h');
  });
});
