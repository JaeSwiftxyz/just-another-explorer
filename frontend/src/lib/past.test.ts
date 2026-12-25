import { describe, expect, it } from 'vitest';
import type { PastResponse, PastRow } from './api';
import { isName } from './names';
import { pastCsv, pastLine, readAll } from './past';

const token = (symbol: string, known = true) => ({ known, mint: `${symbol}mint`, symbol, name: symbol, logo: null });
const row = (over: Partial<PastRow>): PastRow => ({ signature: 'SIG', time: 0, kind: 'app', in: [], out: [], fee: '', deposits: '', with: '', app: '', spam: false, ...over });

describe('history rows', () => {
  it('read like a sentence', () => {
    expect(pastLine(row({ kind: 'swap', out: [{ token: token('SOL'), amount: '2' }], in: [{ token: token('USDC'), amount: '100.5' }] }))).toBe('Swapped 2 SOL for 100.5 USDC');
    expect(pastLine(row({ kind: 'failed', app: 'Jupiter v6' }))).toBe('Failed: Jupiter v6');
    expect(pastLine(row({ kind: 'in', in: [{ token: token('SCAM', false), amount: '5' }] }))).toBe('Received 5 unverified token');
  });

  it('become a CSV that adds up and cannot run anything', () => {
    const rows = [row({ kind: 'out', fee: '0.000005', deposits: '-0.002', with: 'BANK', out: [{ token: token('=HYPER("x")'), amount: '900719925474.099301' }, { token: token('USDC'), amount: '1' }] })];
    const lines = pastCsv(rows, { BANK: 'Binance, main' }).split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe(`1970-01-01 00:00:00,Sent,900719925474.099301,"'=HYPER(""x"")",,,0.000005,-0.002,BANK,"Binance, main",,SIG,"'=HYPER(""x"")mint",`);
    expect(lines[2]).toBe('1970-01-01 00:00:00,Sent,1,USDC,,,,,BANK,"Binance, main",,SIG,USDCmint,');
  });
});

describe('reading every page', () => {
  const page = (n: number, cursor: string | null): PastResponse => ({ ok: true, rows: [row({ signature: String(n) })], names: {}, cursor, read: 1, hidden: 0, reached: n });
  it('follows the cursor to the end', async () => {
    const asked: string[] = [];
    const all = await readAll(async (c) => (asked.push(c), c === '' ? page(2, 'b') : page(1, null)), 10, () => true);
    expect([asked, all.rows.length, all.complete, all.reached]).toEqual([['', 'b'], 2, true, 1]);
  });
  it('keeps what it has when a page fails, and says it is not everything', async () => {
    const all = await readAll(async (c) => (c === '' ? page(2, 'b') : Promise.reject(new Error('busy'))), 10, () => true);
    expect([all.rows.length, all.complete, (all.error as Error).message]).toEqual([1, false, 'busy']);
    expect((await readAll(async () => page(1, 'x'), 3, () => true)).rows).toHaveLength(3);
  });
});

it('knows a name from a website', () => {
  expect(['toly.sns', 'Toly.SOL', '😀.sns'].map(isName)).toEqual([true, true, true]);
  expect(['toly.com', 'https://x.sol/claim', 'a b.sns', 'toly'].map(isName)).toEqual([false, false, false, false]);
});
