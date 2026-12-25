import type { TxResponse } from './api';
import { flowAmount, flowMap, type Lane } from './flow';

const WSOL = 'So11111111111111111111111111111111111111112';

export interface ReceiptLine {
  text: string;
  usd: number | null;
}
export interface Receipt {
  kind: 'payment' | 'swap' | 'failed' | 'empty';
  from: string;
  to: string[];
  /** what the payer handed over; for a swap `got` is what came back */
  paid: ReceiptLine[];
  got: ReceiptLine[];
  /** null when any part has no known price from that day */
  total: number | null;
}

type Source = Pick<TxResponse, 'success' | 'flows' | 'signers' | 'values' | 'fee_payer'>;

/** Reads a transaction as a till receipt. Prices are from the time of payment, never today's. */
export function receiptOf(tx: Source): Receipt {
  const blank = { from: tx.fee_payer ?? tx.signers[0] ?? '', to: [], paid: [], got: [], total: null };
  if (!tx.success) return { kind: 'failed', ...blank };
  if (tx.flows.length === 0) return { kind: 'empty', ...blank };
  const price = new Map(tx.values.filter((v) => v.then_usd !== null && Number(v.amount) > 0).map((v) => [v.mint, v.then_usd! / Number(v.amount)]));
  const line = (l: Lane): ReceiptLine => ({
    text: `${flowAmount(l.amount)} ${l.mint === WSOL ? 'SOL' : (l.token.known && l.token.symbol) || 'unverified token'}`,
    usd: price.has(l.mint) ? l.amount * price.get(l.mint)! : null,
  });
  const sum = (lines: ReceiptLine[]) => (lines.some((l) => l.usd === null) ? null : lines.reduce((n, l) => n + l.usd!, 0));
  const { wallet, stops } = flowMap(tx.flows, tx.signers);
  const lanes = stops.flatMap((s) => s.lanes);
  const sent = lanes.filter((l) => l.sent).map(line);
  const received = lanes.filter((l) => !l.sent).map(line);
  const others = stops.flatMap((s) => s.addresses);
  if (sent.length > 0 && received.length > 0) return { kind: 'swap', from: wallet, to: others, paid: sent, got: received, total: sum(sent) };
  if (sent.length > 0) return { kind: 'payment', from: wallet, to: others, paid: sent, got: [], total: sum(sent) };
  return { kind: 'payment', from: others[0], to: [wallet], paid: received, got: [], total: sum(received) };
}

/** Bar widths drawn from the signature, so every receipt has its own. Decoration: scanners cannot read it. */
export const bars = (signature: string): number[] => [...signature.slice(0, 44)].map((c) => 1 + (c.charCodeAt(0) % 4));
