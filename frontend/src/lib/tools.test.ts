import { describe, expect, it } from 'vitest';
import { alertWallets } from './alerts';
import type { AddressResponse, TokenView } from './api';
import { linkGroups, packBubbles } from './bubbles';
import { compareRows } from './compare';

const token = (symbol: string, known = true): TokenView => ({ known, mint: symbol, symbol, name: symbol, logo: null });
const wallet = (sol: number, holdings: [string, number | null, boolean?][]) =>
  ({ sol_usd: sol, holdings: holdings.map(([mint, usd, known]) => ({ mint, usd, display: '1', token: token(mint, known) })) }) as unknown as AddressResponse;

describe('holder map', () => {
  it.each([
    ['one whale', [60, ...Array(19).fill(0.5)], 940, 440],
    ['even', Array(20).fill(3), 420, 460],
    ['two', [30, 20], 420, 460],
    ['nothing', Array(20).fill(0), 420, 460],
  ])('keeps bubbles apart and in the frame: %s', (_, values, w, h) => {
    const bubbles = packBubbles(values, w, h);
    expect(packBubbles(values, w, h)).toEqual(bubbles);
    bubbles.forEach((a, i) => {
      expect(a.x - a.r).toBeGreaterThanOrEqual(0);
      expect(a.x + a.r).toBeLessThanOrEqual(w);
      expect(a.y - a.r).toBeGreaterThanOrEqual(0);
      expect(a.y + a.r).toBeLessThanOrEqual(h);
      for (const b of bubbles.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r - 1);
    });
  });
  it('groups wallets joined through each other', () => {
    const groups = linkGroups([{ a: 'a', b: 'b' }, { a: 'c', b: 'd' }, { a: 'x', b: 'y' }, { a: 'b', b: 'c' }]);
    expect(new Set(['a', 'b', 'c', 'd'].map((k) => groups.get(k))).size).toBe(1);
    expect(groups.get('x')).toBe(groups.get('y'));
    expect(groups.get('x')).not.toBe(groups.get('a'));
  });
});

describe('compare', () => {
  it('lines up verified tokens, SOL and perps, biggest first', () => {
    const rows = compareRows(wallet(10, [['JUP', 50], ['SPAM', 9999, false], ['NOPRICE', null]]), wallet(0, [['JUP', 5], ['BONK', 20]]), [0, 100]);
    expect(rows.map((r) => [r.name, r.a, r.b])).toEqual([['Perps accounts', 0, 100], ['JUP', 50, 5], ['BONK', 0, 20], ['SOL', 10, 0]]);
  });
});

describe('alerts', () => {
  it('sends wallets only, at most ten', () => {
    const items = [{ kind: 'token' as const, id: 't' }, ...Array.from({ length: 12 }, (_, i) => ({ kind: 'address' as const, id: `w${i}` }))];
    expect(alertWallets(items)).toHaveLength(10);
    expect(alertWallets(items)).not.toContain('t');
  });
});
