import { describe, expect, it } from 'vitest';
import { formatDuration, formatNumber, formatPercent, formatRate, formatTidy } from '../../src/core/format';

const n = (v: number) => formatNumber(v).replace('\u00a0', ' ');

describe('nombres', () => {
  it('abrège en K, M, B...', () => {
    expect([0, 7.9, 999, 1000, 1234, 12_345, 123_456, 999_999, 1e6, 2.5e9, 1e12, 1e15].map(n))
      .toEqual(['0', '7', '999', '1,00 K', '1,23 K', '12,3 K', '123 K', '999 K', '1,00 M', '2,50 B', '1,00 T', '1,00 Qa']);
  });
  it('n\'affiche jamais plus que la réalité', () => {
    expect(n(1999)).toBe('1,99 K');
    expect(n(999.99)).toBe('999');
  });
  it('gère les extrêmes', () => {
    expect(n(-1500)).toBe('-1,50 K');
    expect(n(1e60)).toBe('1,00e60');
    expect(n(Infinity)).toBe('∞');
  });
  it('allège les prix ronds', () => {
    const t = (v: number) => formatTidy(v).replace('\u00a0', ' ');
    expect([100, 1000, 1500, 1230, 10_000, 12_500, 100_000, 4e6].map(t)).toEqual(['100', '1 K', '1,5 K', '1,23 K', '10 K', '12,5 K', '100 K', '4 M']);
  });
  it('formate débits, durées et pourcentages', () => {
    expect(formatRate(0.44)).toBe('0,4');
    expect(formatRate(12)).toBe('12');
    expect(formatDuration(42)).toBe('42 s');
    expect(formatDuration(95)).toBe('1 min 35 s');
    expect(formatDuration(8 * 3600)).toBe('8 h');
    expect(formatDuration(3900)).toBe('1 h 05 min');
    expect(formatPercent(0.125)).toBe('12,5\u00a0%');
  });
});
