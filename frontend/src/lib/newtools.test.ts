import { describe, expect, it } from 'vitest';
import type { Flow, TraceResponse, Whale } from './api';
import { receiptOf } from './receipt';
import { reportText } from './report';
import { tide, whaleLine } from './whales';

const SOL = 'So11111111111111111111111111111111111111112';
const sol = { known: true, mint: SOL, symbol: 'SOL', name: 'Solana', logo: null };
const usdc = { known: true, mint: 'usdc', symbol: 'USDC', name: 'USD Coin', logo: null };
const flow = (from: string, to: string, token: typeof sol, amount: string): Flow => ({ from, to, mint: token.mint, amount, token });
const value = (mint: string, amount: string, then_usd: number | null) => ({ mint, amount, then_usd, now_usd: 9999, symbol: '', direction: 'out' as const });

describe('receipt', () => {
  const tx = { success: true, signers: ['me'], fee_payer: 'me' };
  it('says who paid whom, at the price on the day', () => {
    const r = receiptOf({ ...tx, flows: [flow('me', 'shop', usdc, '25')], values: [value('usdc', '25', 24.99)] });
    expect(r).toMatchObject({ kind: 'payment', from: 'me', to: ['shop'], total: 24.99, paid: [{ text: '25 USDC' }] });
  });
  it('turns a payment round when the signer is the one being paid', () => {
    expect(receiptOf({ ...tx, flows: [flow('boss', 'me', sol, '2')], values: [] })).toMatchObject({ from: 'boss', to: ['me'], total: null });
  });
  it('shows both sides of a swap', () => {
    const r = receiptOf({ ...tx, flows: [flow('me', 'pool', sol, '1'), flow('pool', 'me', usdc, '60')], values: [value(SOL, '1', 60)] });
    expect(r).toMatchObject({ kind: 'swap', paid: [{ text: '1 SOL', usd: 60 }], got: [{ text: '60 USDC' }], total: 60 });
  });
  it('never makes a receipt out of a failed transaction', () => {
    expect(receiptOf({ ...tx, success: false, flows: [flow('me', 'shop', usdc, '25')], values: [] })).toMatchObject({ kind: 'failed', paid: [], total: null });
  });
});

describe('whale feed', () => {
  const end = (name: string, exchange: boolean) => ({ address: name || 'a', name, exchange });
  const move = (from: Whale['from'], to: Whale['to']): Whale => ({ signature: 's', time: 0, amount: 1, usd: 4_000_000, symbol: 'SOL', mint: SOL, token: sol, from, to });
  it('reads like a sentence', () => {
    expect(whaleLine(move(end('', false), end('Binance', true)))).toBe('{from} moved $4.00M of SOL to {to}.');
    expect(whaleLine(move(end('Coinbase', true), end('', false)))).toBe('$4.00M of SOL left {from} for {to}.');
    expect(whaleLine(move(end('Binance', true), end('Binance', true)))).toContain('between two of its own wallets');
  });
  it('counts only money crossing an exchange’s door', () => {
    expect(tide([move(end('', false), end('Binance', true)), move(end('Binance', true), end('OKX', true)), move(end('', false), end('', false))])).toEqual({ in: 4_000_000, out: 0 });
  });
});

it('the theft report carries every full id and names the exchange reached', () => {
  const trace: TraceResponse = {
    ok: true, signature: 'THEFT', time: 1, checked: 1, flagged: [], names: { BANK: 'Binance' },
    hops: [{ ...flow('me', 'thief', sol, '5'), time: 1, signature: 'THEFT', depth: 1, swap: null }, { ...flow('thief', 'BANK', sol, '5'), time: 2, signature: 'CASHOUT', depth: 2, swap: null }],
    ends: [{ address: 'BANK', reason: 'exchange', mint: SOL, token: sol, amount: '5', time: 2 }],
  };
  const text = reportText('me', [{ signature: 'THEFT', time: 1, to: 'thief', recipients: 1, text: '5 SOL', usd: 300 }], [trace], 10);
  for (const part of ['Transaction ID: THEFT', '[CASHOUT]', 'BANK (Binance): 5 SOL', 'about $300.00', 'automatic best guess']) expect(text).toContain(part);
});
