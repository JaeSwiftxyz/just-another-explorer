import { expect, it } from 'vitest';
import type { LapFacts } from './api';
import { makeCard, playRounds, verdict } from './tradeCard';

const quiet: LapFacts = {
  ok: true, done: true, name: '', tx_count: 40, complete: true, failed: 4, fees_sol: '0.0002', first_day: 20000, last_day: 20009, active: 4, streak: 2, gap: 2, busiest: { day: 20003, count: 12 },
  days_from: 20000, days: [], swaps: 0, coins: 0, perps: null, perps_read: true, best: null, worst: null, early: null, made: 20010 * 86400,
};
const card = (more: Partial<LapFacts> = {}, held: number | null = 5) => makeCard({ ...quiet, ...more }, held, 'abc', 'me')!;

it('prints real numbers and picks the animal that fits', () => {
  expect(card().stats.map((s) => s.text)).toEqual(['$5.00', '40', '10 days', '2 days', '0', '90%']);
  expect(card()).toMatchObject({ animal: 'chick', rarity: 'Common' });
  expect(card({}, 2e6)).toMatchObject({ animal: 'whale', line: 'Holds $2.0M. Makes waves when it moves.' });
  const best = { cost: 74.29, got: 550.77, from: 100, t: 164, line: null };
  expect(card({ best }).line).toBe('Turned $74 into $551 in 64 seconds.');
  expect(card({ best: { ...best, got: 80 } }).animal).toBe('chick');
  const perps = { closes: 9, wins: 1, volume: 2e4, fees: 1, win_run: [], loss_run: [], loss_day: false, best_day: null, worst_day: null, liquidations: [] as [string, string, number][] };
  expect(card({ perps }).animal).toBe('bull');
  expect(card({ perps: { ...perps, liquidations: Array(3).fill(['SOL', 'long', 1]) } }).animal).toBe('cat');
  expect(makeCard({ ...quiet, tx_count: 0 }, 0, 'abc', 'me')).toBeNull();
});

it('plays the higher number, and gives no win when the other history was cut short', () => {
  const [a, b] = [card(), card({ tx_count: 400, failed: 40, streak: 1 }, null)];
  expect(playRounds(a, b)).toEqual(['unknown', 'b', 'draw', 'a', 'draw', 'draw']);
  expect(verdict(a, b, playRounds(a, b))).toBe('A draw, 1 each');
  const cut = card({ tx_count: 20000, complete: false, first_day: 20008 });
  expect(cut.stats[1].text).toBe('20,000+');
  expect(playRounds(a, cut)).toEqual(['draw', 'b', 'unknown', 'unknown', 'unknown', 'b']);
});
