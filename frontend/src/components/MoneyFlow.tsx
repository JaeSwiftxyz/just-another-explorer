import { Link } from 'react-router-dom';
import type { Flow } from '../lib/api';
import { shortId } from '../lib/format';
import Monogram from './Monogram';

const WSOL = 'So11111111111111111111111111111111111111112';

/** Flows between the same two addresses become one pair, so a swap shows both tokens on one line each. */
function pairUp(flows: Flow[]): { left: string; right: string; flows: Flow[] }[] {
  const groups: { left: string; right: string; flows: Flow[] }[] = [];
  const byPair = new Map<string, { left: string; right: string; flows: Flow[] }>();
  for (const flow of flows) {
    const key = [flow.from, flow.to].sort().join('|');
    let group = byPair.get(key);
    if (!group) {
      group = { left: flow.from, right: flow.to, flows: [] };
      byPair.set(key, group);
      groups.push(group);
    }
    group.flows.push(flow);
  }
  return groups;
}

export default function MoneyFlow({ flows, names, signers }: { flows: Flow[]; names: Record<string, string>; signers: string[] }) {
  if (flows.length === 0) return null;
  const node = (address: string) => (
    <Link to={`/address/${address}`} className="neu-inset flow-node">
      <img src="/explorer/assets/logos/wallet.svg" alt="" width={24} height={24} />
      <span className="mono small">{names[address] ?? shortId(address)}</span>
      {signers.includes(address) && <span className="muted small">signer</span>}
    </Link>
  );
  return (
    <section className="neu-raised card" aria-labelledby="flow-heading">
      <h2 id="flow-heading" className="label">
        Money flow
      </h2>
      <ul className="flows">
        {pairUp(flows).map((group, i) => (
          <li key={i}>
            {node(group.left)}
            <div className="flow-paths">
              {group.flows.map((flow, j) => {
                const reverse = flow.from !== group.left;
                const symbol = flow.mint === WSOL ? 'SOL' : (flow.token.known && flow.token.symbol) || 'tokens';
                const logo = flow.mint === WSOL ? '/explorer/assets/logos/sol.svg' : flow.token.logo;
                return (
                  <div className="flow-path" key={j}>
                    <div className={reverse ? 'flow-track reverse' : 'flow-track'} aria-hidden="true">
                      <span className="flow-coin" style={{ animationDelay: `${(i + j) * -0.7}s` }}>
                        {logo ? <img src={logo} alt="" width={28} height={28} /> : <Monogram text={symbol} seed={flow.mint} size={28} />}
                      </span>
                    </div>
                    <Link to={`/token/${flow.mint}`} className="hl amount small">
                      <span className="sr-only">{names[flow.from] ?? shortId(flow.from)} sends </span>
                      {flow.amount} {symbol}
                      <span className="sr-only"> to {names[flow.to] ?? shortId(flow.to)}</span>
                    </Link>
                  </div>
                );
              })}
            </div>
            {node(group.right)}
          </li>
        ))}
      </ul>
      <p className="muted small">Worked out from balance changes: who lost and who gained.</p>
    </section>
  );
}
