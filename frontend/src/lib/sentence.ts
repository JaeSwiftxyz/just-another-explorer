export interface SentenceContext {
  addresses: string[];
  /** address -> readable name */
  names: Record<string, string>;
  /** ticker -> mint */
  tokens: Record<string, string>;
  /** mint -> USD */
  prices: Record<string, number | null>;
  /** address -> the reader's own name for it */
  nicknames?: Record<string, string>;
}

export interface Segment {
  type: 'text' | 'address' | 'token' | 'amount';
  text: string;
  href?: string;
  usd?: number;
}

const BASE58 = '[1-9A-HJ-NP-Za-km-z]';
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Splits a written sentence into plain text and the things worth linking. */
export function richSentence(text: string, ctx: SentenceContext): Segment[] {
  const byName = new Map(Object.entries(ctx.names).filter(([, name]) => !ctx.tokens[name]).map(([a, name]) => [name, a]));
  // longest first, so "Kraken 10" is not read as "Kraken 1"
  const words = (list: string[]) => [...list].sort((a, b) => b.length - a.length).map(escape).join('|') || '(?!)';
  const tickers = words(Object.keys(ctx.tokens));
  const pattern = new RegExp(
    [
      `(?<amount>\\d[\\d,]*(?:\\.\\d+)?) (?:[Ww]rapped )?(?<unit>${tickers})(?![\\w])`,
      `(?<![\\w])(?<head>${BASE58}{3,8})(?:\\.\\.\\.|…)(?<tail>${BASE58}{3,8})(?![\\w])`,
      `(?<![\\w])(?<full>${BASE58}{32,44})(?![\\w])`,
      `(?<![\\w])(?<name>${words([...byName.keys()])})(?![\\w])`,
      `(?<![\\w$])(?<ticker>${tickers})(?![\\w])`,
    ].join('|'),
    'g',
  );

  const out: Segment[] = [];
  let from = 0;
  const link = (address: string, matched: string): Segment =>
    Object.values(ctx.tokens).includes(address)
      ? { type: 'token', text: matched, href: `/token/${address}` }
      : { type: 'address', text: ctx.nicknames?.[address] ?? matched, href: `/address/${address}` };

  for (const match of text.matchAll(pattern)) {
    const g = match.groups!;
    let segment: Segment | null = null;
    if (g.unit) {
      const mint = ctx.tokens[g.unit];
      const price = ctx.prices[mint];
      segment = { type: 'amount', text: match[0], href: `/token/${mint}` };
      if (price != null) segment.usd = Math.round(Number(g.amount.replace(/,/g, '')) * price * 1e6) / 1e6;
    } else if (g.head) {
      // only a single possible account gets a link
      const hits = [...new Set(ctx.addresses)].filter((a) => a.startsWith(g.head) && a.endsWith(g.tail));
      if (hits.length === 1) segment = link(hits[0], match[0]);
    } else if (g.full) {
      segment = link(g.full, match[0]);
    } else if (g.name) {
      segment = link(byName.get(g.name)!, match[0]);
    } else if (g.ticker) {
      segment = { type: 'token', text: match[0], href: `/token/${ctx.tokens[g.ticker]}` };
    }
    if (!segment) continue;
    if (match.index > from) out.push({ type: 'text', text: text.slice(from, match.index) });
    out.push(segment);
    from = match.index + match[0].length;
  }
  if (from < text.length) out.push({ type: 'text', text: text.slice(from) });
  return out;
}
