import type { Stock, StockIssuer } from './api';
import { formatPrice } from './format';

export interface Issuer {
  name: string;
  what: string; // finishes "What you own:"
  detail: string;
  swap: string;
  votes: string;
  dividends: string;
  source: string;
}

/** Read from each issuer's own documents on 25 December 2026. Listed from the closest to a real share to the furthest. */
export const ISSUERS: Record<StockIssuer, Issuer> = {
  backpack: {
    name: 'Backpack Securities',
    what: 'A token you can swap for the real share',
    detail: 'The closest to a real share. People who pass Backpack’s checks can swap the token for the share itself and move it to a normal broker. Until then you rely on Backpack, which holds the shares.',
    swap: 'Yes, if you pass its checks',
    votes: 'Only after swapping for the share',
    dividends: 'Buys more of the share for you',
    source: 'https://support.backpack.exchange/backpack-securities/tokenized-securities',
  },
  ondo: {
    name: 'Ondo',
    what: 'An IOU that follows the share price',
    detail: 'A note from a company set up for this. It can be cashed in for what the shares behind it are worth, and holders have first claim on those shares if Ondo fails. You are not a shareholder.',
    swap: 'No, but it can be cashed in',
    votes: 'No',
    dividends: 'Added to the token’s value',
    source: 'https://docs.ondo.finance/ondo-stocks/legal-and-regulatory',
  },
  xstocks: {
    name: 'xStocks',
    what: 'A certificate that follows the share price',
    detail: 'A certificate from Backed, a company in Jersey, which says real shares held by a custodian back every one. You get the price moves, not the share.',
    swap: 'No',
    votes: 'No',
    dividends: 'Added to the token’s value',
    source: 'https://docs.xstocks.fi/docs/product-legal-overview',
  },
  tessera: {
    name: 'Tessera',
    what: 'A slice of a loan, linked to a company',
    detail: 'Tessera calls these loan participation rights, not shares. The price it is checked against here is an estimate, not a market price.',
    swap: 'No',
    votes: 'No',
    dividends: 'Not a share, so none',
    source: 'https://docs.tessera.pe/overview/how-do-tessera-token-work',
  },
  prestocks: {
    name: 'PreStocks',
    what: 'A bet on what a company is worth',
    detail: 'PreStocks says its tokens give no ownership, votes, dividends or information, and that the companies have nothing to do with them. In May 2026 OpenAI and Anthropic both warned that share transfers used to back tokens like these are not valid. The price it is checked against here is an estimate, not a market price.',
    swap: 'No',
    votes: 'No',
    dividends: 'No',
    source: 'https://prestocks.com/faq',
  },
};

/** The gap in words. Under a tenth of a percent is the same price to anybody buying. */
export function gapLine(s: Pick<Stock, 'gap' | 'listed' | 'share'>): string {
  const real = s.listed ? 'the real share' : 'the estimate';
  if (Math.abs(s.gap) < 0.1) return `Same price as ${real}`;
  return `${Math.abs(s.gap).toFixed(1)}% ${s.gap > 0 ? 'dearer' : 'cheaper'} than ${real}`;
}

/** What $100 of tokens buys, in real shares' money. */
export const hundred = (s: Pick<Stock, 'gap'>): string => formatPrice(100 / (1 + s.gap / 100));

/** How far the bar reaches from the middle, 0 to 50. Square root, so 0.5% can be seen and 40% still fits. */
export const reach = (gap: number): number => Math.min(50, Math.sqrt(Math.abs(gap)) * 8);
