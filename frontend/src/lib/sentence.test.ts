import { describe, expect, it } from 'vitest';
import { richSentence } from './sentence';

const ME = 'J7eW5qpETtJ7S8JSQ5zgz4ntyXpoP4hpoXtvy3oyjJfb';
const OTHER = '8FnX3xoQRhKzQ2oFyq7yLbkNfa9gEkqGSVXVxEBbFzLo';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SOL = 'So11111111111111111111111111111111111111112';
const ctx = {
  addresses: [ME, OTHER, USDC],
  names: { [USDC]: 'USDC' },
  tokens: { SOL, USDC },
  prices: { [SOL]: 60, [USDC]: 1 },
};
const links = (text: string, over = {}) =>
  richSentence(text, { ...ctx, ...over }).filter((s) => s.type !== 'text').map((s) => [s.type, s.text, s.href, s.usd]);

describe('richSentence', () => {
  it('links shortened wallets and prices amounts', () => {
    const text = 'The wallet J7eW...jJfb sent 4.0926 SOL (wrapped) to 8FnX…bFzLo and received 1,427.5 USDC.';
    expect(links(text)).toEqual([
      ['address', 'J7eW...jJfb', `/address/${ME}`, undefined],
      ['amount', '4.0926 SOL', `/token/${SOL}`, 245.556],
      ['address', '8FnX…bFzLo', `/address/${OTHER}`, undefined],
      ['amount', '1,427.5 USDC', `/token/${USDC}`, 1427.5],
    ]);
    expect(richSentence(text, ctx).map((s) => s.text).join('')).toBe(text);
  });
  it('links full addresses, names and bare tickers', () => {
    expect(links(`${OTHER} swapped into USDC`)).toEqual([
      ['address', OTHER, `/address/${OTHER}`, undefined],
      ['token', 'USDC', `/token/${USDC}`, undefined],
    ]);
    expect(links('Sent to Kraken 1.', { names: { [OTHER]: 'Kraken 1' } })).toEqual([['address', 'Kraken 1', `/address/${OTHER}`, undefined]]);
  });
  it('prices an amount written as wrapped SOL', () => {
    expect(links('sent 2 wrapped SOL')).toEqual([['amount', '2 wrapped SOL', `/token/${SOL}`, 120]]);
  });
  it('never guesses a link', () => {
    const twin = 'J7eWzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzjJfb';
    expect(links('J7eW...jJfb and Zzzz...zzzz', { addresses: [ME, twin] })).toEqual([]);
    expect(links('5 BONK', { prices: {} })).toEqual([]);
    expect(links('4 SOL', { prices: {} })).toEqual([['amount', '4 SOL', `/token/${SOL}`, undefined]]);
  });
});
