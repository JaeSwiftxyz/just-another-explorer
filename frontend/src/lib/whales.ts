import type { Whale } from './api';
import { formatUsd } from './format';

export type Tide = 'in' | 'out' | 'between' | 'private';

export function tideOf({ from, to }: Pick<Whale, 'from' | 'to'>): Tide {
  if (from.exchange && to.exchange) return 'between';
  if (to.exchange) return 'in';
  return from.exchange ? 'out' : 'private';
}

export const TIDE_LABEL: Record<Tide, string> = { in: 'Into an exchange', out: 'Out of an exchange', between: 'Between exchanges', private: 'Between wallets' };

/** One plain sentence with {from} and {to} left open, so the page can link them. */
export function whaleLine(move: Whale): string {
  const what = `${formatUsd(move.usd)} of ${move.symbol}`;
  switch (tideOf(move)) {
    case 'between':
      return move.from.name === move.to.name ? `{from} moved ${what} between two of its own wallets.` : `${what} went from {from} to {to}.`;
    case 'in':
      return `{from} moved ${what} to {to}.`;
    case 'out':
      return `${what} left {from} for {to}.`;
    default:
      return `{from} sent ${what} to {to}.`;
  }
}

/** Dollars that went into exchanges, and out of them. */
export const tide = (moves: Whale[]) => ({
  in: moves.filter((m) => tideOf(m) === 'in').reduce((n, m) => n + m.usd, 0),
  out: moves.filter((m) => tideOf(m) === 'out').reduce((n, m) => n + m.usd, 0),
});
