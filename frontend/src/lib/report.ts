import type { Sent, TraceEnd, TraceResponse } from './api';
import { formatUsd, utcTime } from './format';

const WSOL = 'So11111111111111111111111111111111111111112';
const symbol = (mint: string, token: { known: boolean; symbol: string }) => (mint === WSOL ? 'SOL' : token.known && token.symbol ? token.symbol : `tokens (mint ${mint})`);

export function endText(end: TraceEnd, name: string): string {
  switch (end.reason) {
    case 'exchange':
      return `Reached ${name}, an exchange`;
    case 'held':
      return 'Still there, as far as we can see';
    case 'busy':
      return 'Reached a very busy wallet, probably a service or a bot, where one person’s money cannot be told from another’s';
    case 'seen':
      return 'Came back to a wallet already on this trail';
    case 'unread':
      return 'Could not be read just now';
    default:
      return 'Moves on from here, but this is as far as we follow';
  }
}

/** The whole case as plain text: what exchanges and the police ask for, in one block that survives copy and paste. */
export function reportText(wallet: string, thefts: Sent[], traces: TraceResponse[], now: number): string {
  const names: Record<string, string> = Object.assign({}, ...traces.map((t) => t.names));
  const who = (address: string) => (names[address] ? `${address} (${names[address]})` : address);
  const total = thefts.reduce((n, t) => n + (t.usd ?? 0), 0);
  const ends = traces.flatMap((t) => t.ends);
  const reached = [...new Map(ends.filter((e) => e.reason === 'exchange').map((e) => [e.address, e])).values()];
  const flagged = [...new Set(traces.flatMap((t) => t.flagged))];
  const out = [
    'REPORT OF STOLEN CRYPTOCURRENCY (SOLANA)',
    `Prepared ${utcTime(now)} with justanotherexplorer.com`,
    '',
    'MY WALLET',
    wallet,
    '',
    `TRANSACTIONS I DID NOT AUTHORISE (${thefts.length})`,
    ...thefts.flatMap((t, i) => [`${i + 1}. ${utcTime(t.time)}`, `   Amount: ${t.text}${t.usd === null ? '' : ` (${formatUsd(t.usd)} at today's prices)`}`, `   Sent to: ${who(t.to)}${t.recipients > 1 ? ` and ${t.recipients - 1} other` : ''}`, `   Transaction ID: ${t.signature}`]),
    ...(total > 0 ? [`Total: about ${formatUsd(total)} at today's prices.`] : []),
    '',
    'WHERE THE MONEY WENT',
    ...traces.flatMap((trace, i) => [
      `From theft ${thefts.findIndex((t) => t.signature === trace.signature) + 1 || i + 1}:`,
      ...trace.hops.map((h) =>
        h.swap
          ? `   ${utcTime(h.time)}  ${who(h.from)} swapped ${h.amount} ${symbol(h.mint, h.token)} for ${h.swap.amount} ${symbol(h.swap.mint, h.swap.token)}  [${h.signature}]`
          : `   ${utcTime(h.time)}  ${h.amount} ${symbol(h.mint, h.token)}  ${who(h.from)} -> ${who(h.to)}  [${h.signature}]`,
      ),
      ...trace.ends.map((e) => `   END: ${e.address}: ${endText(e, names[e.address] ?? 'an exchange')}.`),
    ]),
    '',
    ...(reached.length > 0
      ? ['EXCHANGE DEPOSIT ADDRESSES REACHED', ...reached.map((e) => `${who(e.address)}: ${e.amount} ${symbol(e.mint, e.token)} on ${utcTime(e.time)}`), 'I ask the exchange to preserve its records and, where the law allows, hold these funds while police investigate.', '']
      : []),
    ...(flagged.length > 0 ? ['WALLETS ALREADY NAMED IN PUBLIC HACK REPORTS OR SANCTIONS LISTS', ...flagged, ''] : []),
    'WHAT ELSE TO ADD',
    'How the theft happened, any website, app or person involved, and when you noticed.',
    '',
    'LIMITS OF THIS REPORT',
    'Every transaction ID can be checked on the public Solana blockchain. The trail after each theft is an automatic best guess: money is followed in the order it left each wallet, and it does not say who owns a wallet.',
  ];
  return out.join('\n');
}
