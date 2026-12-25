import { describe, expect, it } from 'vitest';
import charts from '../../../lib/history-charts.json';
import { dateWords, nextHash, weekDate } from './history';

describe('history helpers', () => {
  it('writes dates in words, with or without a day', () => {
    expect(dateWords('2017-11')).toBe('November 2017');
    expect(dateWords('2018-02-13')).toBe('13 February 2018');
  });
  it('makes a real SHA-256 chain that a message changes', async () => {
    expect(await nextHash('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(await nextHash('a', 'bc')).toBe(await nextHash('abc'));
    expect(await nextHash('abc', '!')).not.toBe(await nextHash('abc'));
  });
  it('ends every chart within a fortnight of the date it was refreshed', () => {
    for (const series of [charts.price, charts.tvl, charts.dollars, charts.trading]) {
      const gap = Date.parse(charts.updated) - Date.parse(weekDate(series, series.values.length - 1));
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(15 * 86400000);
    }
  });
});
