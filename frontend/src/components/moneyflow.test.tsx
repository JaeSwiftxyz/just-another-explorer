import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Flow } from '../lib/api';
import MoneyFlow from './MoneyFlow';

const token = (mint: string, symbol: string) => ({ known: true, mint, symbol, name: symbol, logo: null });
const flow = (from: string, to: string, mint: string, symbol: string, amount: string): Flow => ({ from, to, mint, amount, token: token(mint, symbol) });

describe('money flow', () => {
  it('merges opposite flows between the same two addresses into one pair', () => {
    const A = 'J7eW5qpETtJ7S8JSQ5zgz4ntyXpoP4hpoXtvy3oyjJfb';
    const B = '8FnX3xo2jX7nZcX4yQhX5L9k2vYqP5tW1mR7sD8bFzLo';
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <MoneyFlow
          flows={[flow(A, B, 'So11111111111111111111111111111111111111112', 'SOL', '4.0926'), flow(B, A, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'USDC', '427.03')]}
          names={{}}
          signers={[A]}
        />
      </MemoryRouter>,
    );
    expect(html.match(/class="neu-inset flow-node"/g)).toHaveLength(2);
    expect(html.match(/flow-track/g)).toHaveLength(2);
    expect(html).toContain('flow-track reverse');
    expect(html).toContain('4.0926');
    expect(html).toContain('427.03');
  });
});
