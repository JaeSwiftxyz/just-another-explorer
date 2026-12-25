import type { AddressResponse } from './api';

export interface CompareRow {
  name: string;
  mint: string;
  a: number;
  b: number;
}

const SOL = 'So11111111111111111111111111111111111111112';

/** Dollar value of each verified token in either wallet, biggest first, with SOL and perps as rows of their own. */
export function compareRows(a: AddressResponse, b: AddressResponse, perps: [number, number]): CompareRow[] {
  const rows = new Map<string, CompareRow>([[SOL, { name: 'SOL', mint: SOL, a: a.sol_usd ?? 0, b: b.sol_usd ?? 0 }]]);
  for (const [side, wallet] of [['a', a], ['b', b]] as const) {
    for (const h of wallet.holdings) {
      if (!h.token.known || h.usd === null) continue;
      const row = rows.get(h.mint) ?? { name: h.token.symbol, mint: h.mint, a: 0, b: 0 };
      row[side] += h.usd;
      rows.set(h.mint, row);
    }
  }
  if (perps[0] + perps[1] > 0) rows.set('perps', { name: 'Perps accounts', mint: '', a: perps[0], b: perps[1] });
  return [...rows.values()].filter((r) => r.a + r.b >= 0.01).sort((x, y) => y.a + y.b - (x.a + x.b));
}
