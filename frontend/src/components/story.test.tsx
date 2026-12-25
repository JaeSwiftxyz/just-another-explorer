import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { StoryStep } from '../lib/api';
import TxStory, { netSoFar, seats } from './TxStory';
import WalletStory from './WalletStory';

const step = (direction: 'in' | 'out', amount: string, symbol: string, mint: string, counterparty = 'B'): StoryStep => ({
  mint,
  symbol,
  amount,
  direction,
  counterparty,
  program: 'Jupiter v6',
  token: { known: true, mint, symbol, name: symbol, logo: null },
});
const steps = [step('out', '4.0926', 'SOL', 'So11111111111111111111111111111111111111112'), step('in', '427.034432', 'USDC', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')];

describe('story', () => {
  it('tracks the running net change per token', () => {
    expect(netSoFar(steps, 0)).toEqual([{ mint: steps[0].mint, symbol: 'SOL', amount: -4.0926 }]);
    expect(netSoFar(steps, 1).map((n) => [n.symbol, Math.round(n.amount * 1e6) / 1e6])).toEqual([['SOL', -4.0926], ['USDC', 427.034432]]);
  });
  it('seats every other address inside the stage, never on the wallet', () => {
    expect(seats(1)[0].x).toBeGreaterThan(70);
    for (let n = 2; n <= 8; n++) {
      const all = seats(n);
      expect(new Set(all.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)).size).toBe(n);
      for (const p of all) {
        expect(Math.hypot(p.x - 50, p.y - 50)).toBeGreaterThan(30);
        expect(Math.min(p.x, p.y, 100 - p.x, 100 - p.y)).toBeGreaterThan(10);
      }
    }
  });
  it('offers the replay and the wallet story starts with its own button', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <TxStory steps={steps} names={{ B: 'Other wallet' }} fee="0.000005" />
        <WalletStory address="A" />
      </MemoryRouter>,
    );
    expect(html).toContain('2 transfers');
    expect(html).toContain('Tell me its story');
    expect(html).toContain('Replay this transaction');
  });
});
