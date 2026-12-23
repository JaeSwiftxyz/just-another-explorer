import { describe, expect, it } from 'vitest';
import { revealCounts } from './reveal';

describe('revealCounts', () => {
  it('spreads the typed characters across segments in order', () => {
    expect(revealCounts(['ab', 'cde', 'f'], 0)).toEqual([0, 0, 0]);
    expect(revealCounts(['ab', 'cde', 'f'], 3)).toEqual([2, 1, 0]);
    expect(revealCounts(['ab', 'cde', 'f'], 99)).toEqual([2, 3, 1]);
  });
});
