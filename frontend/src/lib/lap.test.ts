import { describe, expect, it } from 'vitest';
import type { LapFacts } from './api';
import { lapScript } from './lapScript';
import { aacPackets, mp4 } from './mp4';

const quiet: LapFacts = {
  ok: true, done: true, name: '', tx_count: 40, complete: true, failed: 0, fees_sol: '0.0002', first_day: 20000, last_day: 20009, active: 4, streak: 2, gap: 2, busiest: { day: 20003, count: 12 },
  days_from: 20000, days: [9, 9, 0, 12, 0, 0, 0, 0, 0, 10], swaps: 0, coins: 0, perps: null, perps_read: true, best: null, worst: null, early: null, made: 20010 * 86400,
};
const busy: LapFacts = {
  ...quiet, name: 'me.sns', tx_count: 14418, failed: 2112, best: { cost: 74.29, got: 550.77, from: 20003 * 86400, t: 20003 * 86400 + 64, line: [[0, 1], [1, 7]] }, worst: { cost: 240.08, got: 23.85, from: 20001 * 86400, t: 20001 * 86400 + 369, line: null },
  early: { mint: 'm', symbol: 'VVV', sold: 22.64, now: 32.32, missed: 331, t: 20002 * 86400, line: null },
  perps: { closes: 881, wins: 454, volume: 6100614.85, fees: 4608.59, win_run: Array(17).fill(3), loss_run: Array(18).fill(-9), loss_day: true, best_day: { day: 20001, usd: 504.98, pnls: [500, 4.98] }, worst_day: { day: 20000, usd: -669.84, pnls: [-669.84] }, liquidations: Array(52).fill(['SOL', 'long', 12.5]) },
};
const words = (o: unknown) => JSON.stringify(o);

describe('wallet films', () => {
  it('tells the two stories from one busy wallet', () => {
    const hype = lapScript(busy, 'hype', 'me.sns')!;
    expect(hype.one).toMatchObject({ kind: 'flip', a: '$74', b: '$551', big: '×7.4', small: 'IN 64 SECONDS.', as: 'BOUGHT 00:00:00' });
    expect(hype.two).toMatchObject({ kind: 'streak', count: 17, word: 'WINS' });
    expect(hype.facts.map((f) => f.n)).toEqual(['$6.1M', '14,418', '+$505', '454']);
    expect(hype.reel.at(-1)).toBe('LEGEND');
    const roast = lapScript(busy, 'roast', 'me.sns')!;
    expect(roast.one).toMatchObject({ kind: 'stack', big: '52 TIMES.', count: 52 });
    expect(roast.one.kind === 'stack' && roast.one.items.length).toBe(40);
    expect(roast.two).toMatchObject({ kind: 'flip', big: '−90%', small: 'IN 6 MINUTES.' });
    expect(roast.facts).toHaveLength(4);
    expect(roast.reel.at(-1)).toBe('PAPERHAND');
    expect(roast.reel).toHaveLength(16);
  });
  it('fills both films for a quiet wallet without inventing trades', () => {
    for (const mode of ['hype', 'roast'] as const) {
      const s = lapScript(quiet, mode, 'abc')!;
      expect(s.facts).toHaveLength(4);
      expect(s.receipt.rows).toHaveLength(6);
      expect(s.reel).toHaveLength(16);
      expect(s.one.kind).toBe('tally');
      expect(words(s)).not.toMatch(/WINS|LIQUIDATED|PERP|undefined|NaN|\$/);
      expect(s.dive[0]).toBeGreaterThanOrEqual(0);
    }
  });
  it('never claims an overall profit, and leaves a wallet with almost no history alone', () => {
    expect(words(lapScript(busy, 'hype', 'x'))).not.toMatch(/TOTAL PROFIT|IN PROFIT|LOSS|LIQUIDATED|\bUP\b/);
    expect(lapScript({ ...quiet, tx_count: 9 }, 'hype', 'x')).toBeNull();
  });
  it('says when a history was too long to read in full', () => {
    expect(words(lapScript({ ...quiet, tx_count: 20000, complete: false }, 'hype', 'x'))).toMatch(/20,000\+.*"DAYS ACTIVE","4\+"/);
  });
});

describe('mp4', () => {
  // two AAC packets of 3 and 2 bytes, 48 kHz stereo
  const adts = (body: number[]) => [0xff, 0xf1, 0x4c, 0x80, (body.length + 7) >> 3, (((body.length + 7) & 7) << 5) | 31, 0xfc, ...body];
  const sound = aacPackets(Uint8Array.from([...adts([1, 2, 3]), ...adts([4, 5])]));
  it('splits an AAC file into packets', () => {
    expect([sound.rate, sound.channels, [...sound.config]]).toEqual([48000, 2, [0x11, 0x90]]);
    expect(sound.packets.map((q) => [...q])).toEqual([[1, 2, 3], [4, 5]]);
  });
  it('points each chunk at its own bytes', () => {
    const frames = [0, 1, 2].map((i) => ({ data: Uint8Array.from([100 + i, 0]), time: Math.round((i * 1e6) / 2), key: i === 0 }));
    const file = mp4({ width: 16, height: 16, fps: 2, avcC: Uint8Array.from([1]), frames, sound });
    const view = new DataView(file.buffer);
    const at = (name: string) => [...file.keys()].filter((i) => String.fromCharCode(...file.slice(i, i + 4)) === name);
    const starts = at('stco').map((i) => view.getUint32(i + 12));
    expect(file[starts[0]]).toBe(100);
    expect([...file.slice(starts[1], starts[1] + 3)]).toEqual([1, 2, 3]);
    expect(view.getUint32(0) + view.getUint32(view.getUint32(0)) + 4).toBe(at('mdat')[0]);
  });
});
