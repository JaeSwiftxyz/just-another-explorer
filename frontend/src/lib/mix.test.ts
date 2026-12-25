import { describe, expect, it } from 'vitest';
import { mixSlices } from './mix';

describe('wallet mix', () => {
  it('orders slices, drops empty ones and fills the ring', () => {
    const slices = mixSlices([{ name: 'ZEC', usd: 25 }, { name: 'SOL', usd: 75 }, { name: 'dust', usd: 0 }]);
    expect(slices.map((s) => [s.name, s.pct, s.start])).toEqual([['SOL', 75, 0], ['ZEC', 25, 75]]);
  });
  it('folds everything past five into Other', () => {
    const slices = mixSlices([1, 2, 3, 4, 5, 6, 7].map((usd) => ({ name: `t${usd}`, usd })));
    expect(slices.map((s) => s.name)).toEqual(['t7', 't6', 't5', 't4', 't3', 'Other']);
    expect(slices[5].usd).toBe(3);
  });
  it('is empty for an empty wallet', () => expect(mixSlices([])).toEqual([]));
});
