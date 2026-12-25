import { expect, it } from 'vitest';
import { gapLine, hundred, reach } from './stocks';

it('puts the gap into words without calling a private estimate a real price', () => {
  expect(gapLine({ gap: -0.45, listed: true, share: 1 })).toBe('0.5% cheaper than the real share');
  expect(gapLine({ gap: 22.91, listed: false, share: 1 })).toBe('22.9% dearer than the estimate');
  expect(gapLine({ gap: 0.02, listed: true, share: 1 })).toBe('Same price as the real share');
  expect(hundred({ gap: 25 })).toBe('$80.00');
  expect([reach(0), reach(-4), reach(400)]).toEqual([0, 16, 50]);
});
