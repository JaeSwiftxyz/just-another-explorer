import type { Flow, TokenView } from './api';

/** One token going one way between the wallet on the left and a stop on the right. */
export interface Lane {
  mint: string;
  token: TokenView;
  sent: boolean;
  amount: number;
}

export interface FlowMap {
  wallet: string;
  stops: { addresses: string[]; lanes: Lane[] }[];
  /** each pool-to-pool path the money took, in order */
  routes: Flow[][];
  /** transfers that are not part of the picture above, such as fees paid to a third address */
  rest: Flow[];
}

function lanes(wallet: string, flows: Flow[]): Lane[] {
  const byKey = new Map<string, Lane>();
  for (const flow of flows) {
    const sent = flow.from === wallet;
    const key = `${sent}|${flow.mint}`;
    const lane = byKey.get(key) ?? { mint: flow.mint, token: flow.token, sent, amount: 0 };
    lane.amount += Number(flow.amount);
    byKey.set(key, lane);
  }
  return [...byKey.values()].sort((a, b) => Number(b.sent) - Number(a.sent));
}

/** Puts one wallet on the left and lays every flow out around it. A swap through several pools keeps one stop and gets a route. */
export function flowMap(flows: Flow[], signers: string[], viewed?: string): FlowMap {
  const wallet = [viewed, ...signers].find((a) => a && flows.some((f) => f.from === a || f.to === a)) ?? flows[0].from;
  const mine = flows.filter((f) => f.from === wallet || f.to === wallet);
  const others = flows.filter((f) => !mine.includes(f));
  const peer = (f: Flow) => (f.from === wallet ? f.to : f.from);
  const peers = [...new Set(mine.map(peer))];
  const swapped = mine.some((f) => f.from === wallet) && mine.some((f) => f.to === wallet);

  if (!swapped || peers.length === 1) {
    return { wallet, stops: peers.map((p) => ({ addresses: [p], lanes: lanes(wallet, mine.filter((f) => peer(f) === p)) })), routes: [], rest: others };
  }

  const unused = new Set(flows);
  const take = (match: (f: Flow) => boolean) => {
    const found = [...unused].find(match);
    if (found) unused.delete(found);
    return found;
  };
  const routes: Flow[][] = [];
  const rest: Flow[] = [];
  for (const start of mine.filter((f) => f.from === wallet)) {
    unused.delete(start);
    const path = [start];
    for (let last: Flow | undefined = start; last && last.to !== wallet; ) {
      const { to, mint }: Flow = last;
      last = take((f) => f.from === to && f.mint !== mint);
      if (last) path.push(last);
    }
    if (path.length > 1) routes.push(path);
    else rest.push(start);
  }
  // money that came back from a pool no path above reached: walk it backwards
  for (const end of mine.filter((f) => f.to === wallet)) {
    if (!unused.delete(end)) continue;
    const path = [end];
    for (let first: Flow | undefined = end; first; ) {
      const { from, mint }: Flow = first;
      first = take((f) => f.to === from && f.mint !== mint);
      if (first) path.unshift(first);
    }
    routes.push(path);
  }
  return { wallet, stops: [{ addresses: peers, lanes: lanes(wallet, mine) }], routes, rest: [...rest, ...unused] };
}

/** Two decimals from 100 up, four from 1 up, four significant digits below that. */
export const flowAmount = (n: number) =>
  n.toLocaleString('en-US', n >= 1 ? { maximumFractionDigits: n >= 100 ? 2 : 4 } : { maximumSignificantDigits: 4 });
