import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { Flow } from '../lib/api';
import { flowAmount, flowMap } from '../lib/flow';
import MoneyFlow from './MoneyFlow';

const flow = (from: string, to: string, symbol: string, amount: string): Flow => ({
  from,
  to,
  mint: `mint-${symbol}`,
  amount,
  token: { known: true, mint: `mint-${symbol}`, symbol, name: symbol, logo: null },
});
const path = (flows: Flow[]) => flows.map((f) => `${f.from}>${f.token.symbol}>${f.to}`).join(' ');
const count = (html: string, part: string) => html.split(part).length - 1;

describe('flow map', () => {
  const swap = [flow('me', 'A', 'SOL', '4.0926'), flow('A', 'me', 'USDC', '427.034432')];

  it('keeps one stop when the same two addresses trade both ways', () => {
    const map = flowMap(swap, ['me']);
    expect(map.wallet).toBe('me');
    expect(map.stops).toHaveLength(1);
    expect(map.stops[0].lanes.map((l) => [l.sent, l.token.symbol])).toEqual([[true, 'SOL'], [false, 'USDC']]);
    expect([map.routes, map.rest]).toEqual([[], []]);
  });

  it('turns pool hops into one route and leaves the fee out of it', () => {
    const map = flowMap(
      [flow('me', 'A', 'ETH', '0.50949'), flow('me', 'fee', 'ETH', '0.00051'), flow('C', 'me', 'ZEC', '1.01310551'), flow('A', 'B', 'USDT', '796.4661'), flow('B', 'C', 'USDC', '796.150862')],
      ['me'],
    );
    expect(map.stops).toHaveLength(1);
    expect(map.stops[0].lanes[0].amount).toBeCloseTo(0.51);
    expect(map.routes.map(path)).toEqual(['me>ETH>A A>USDT>B B>USDC>C C>ZEC>me']);
    expect(path(map.rest)).toBe('me>ETH>fee');
  });

  it('follows every branch of a split swap, forwards then backwards', () => {
    const map = flowMap(
      [flow('me', 'A', 'ETH', '2'), flow('me', 'D', 'ETH', '1'), flow('B', 'me', 'JLP', '5'), flow('C', 'me', 'JLP', '4'), flow('D', 'me', 'JLP', '3'), flow('A', 'B', 'SOL', '7'), flow('A', 'C', 'SOL', '6')],
      ['me'],
    );
    expect(map.routes.map(path)).toEqual(['me>ETH>A A>SOL>B B>JLP>me', 'me>ETH>D D>JLP>me', 'A>SOL>C C>JLP>me']);
    expect(map.rest).toEqual([]);
  });

  it('gives each recipient its own row and can be read from the wallet you came from', () => {
    const sends = [flow('me', 'A', 'SOL', '1'), flow('me', 'B', 'SOL', '2')];
    expect(flowMap(sends, ['me']).stops.map((s) => s.addresses)).toEqual([['A'], ['B']]);
    const received = flowMap(sends, ['me'], 'B');
    expect(received.wallet).toBe('B');
    expect(received.stops[0].lanes[0].sent).toBe(false);
    expect(path(received.rest)).toBe('me>SOL>A');
    expect(flowMap(sends, ['me'], 'stranger').wallet).toBe('me');
  });

  it('never loops when pools trade back and forth', () => {
    const map = flowMap([flow('me', 'A', 'X', '1'), flow('A', 'B', 'Y', '1'), flow('B', 'A', 'Z', '1'), flow('A', 'B', 'X', '1'), flow('C', 'me', 'Q', '1')], ['me']);
    expect(map.routes.flat().length + map.rest.length).toBe(5);
  });

  it('shortens amounts without hiding small ones', () => {
    expect([flowAmount(427.034432), flowAmount(0.00051), flowAmount(1234567.5)]).toEqual(['427.03', '0.00051', '1,234,567.5']);
  });
});

describe('money flow', () => {
  it('draws sent and received lanes between two panels', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <MoneyFlow flows={[flow('me', 'A', 'SOL', '4.0926'), flow('A', 'me', 'USDC', '427.03')]} names={{}} signers={['me']} prices={{ 'mint-USDC': 1 }} />
      </MemoryRouter>,
    );
    expect(count(html, 'neu-inset flow-node')).toBe(2);
    expect(count(html, 'flow-lane sent')).toBe(1);
    expect(count(html, 'flow-lane received')).toBe(1);
    expect(html).toContain('4.0926 SOL');
    expect(html).toContain('≈ $427.03');
  });
});
