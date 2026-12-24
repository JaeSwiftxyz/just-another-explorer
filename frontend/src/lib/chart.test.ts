import { describe, expect, it } from 'vitest';
import { CANDLE_LABEL, chartPath } from './chart';

describe('chartPath', () => {
  it('maps values into the box', () => {
    expect(chartPath([0, 10], 100, 40, 0)).toBe('M 0 40 L 100 0');
    expect(chartPath([10, 0], 100, 40, 0)).toBe('M 0 0 L 100 40');
  });
  it('handles empty, single and flat series', () => {
    expect(chartPath([], 100, 40)).toBe('');
    expect(chartPath([5], 100, 40, 0)).toBe('M 50 20');
    expect(chartPath([5, 5, 5], 100, 40, 0)).toBe('M 0 20 L 50 20 L 100 20');
  });
  it('labels the candle size of each range', () => {
    expect(CANDLE_LABEL['24h']).toBe('15-minute candles');
    expect(CANDLE_LABEL['7d']).toBe('15-minute candles');
    expect(Object.keys(CANDLE_LABEL)).toEqual(['24h', '7d', '30d', '1y']);
  });
});
