import { Link } from 'react-router-dom';
import type { Flow } from '../lib/api';
import { shortId } from '../lib/format';
import Monogram from './Monogram';

const WSOL = 'So11111111111111111111111111111111111111112';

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
        {flows.map((flow, i) => {
          const symbol = flow.mint === WSOL ? 'SOL' : (flow.token.known && flow.token.symbol) || 'tokens';
          const logo = flow.mint === WSOL ? '/explorer/assets/logos/sol.svg' : flow.token.logo;
          return (
            <li key={i}>
              {node(flow.from)}
              <div className="flow-path">
                <div className="flow-track" aria-hidden="true">
                  <span className="flow-coin" style={{ animationDelay: `${i * -0.7}s` }}>
                    {logo ? <img src={logo} alt="" width={28} height={28} /> : <Monogram text={symbol} seed={flow.mint} size={28} />}
                  </span>
                </div>
                <Link to={`/token/${flow.mint}`} className="hl amount small">
                  <span className="sr-only">sends </span>
                  {flow.amount} {symbol}
                  <span className="sr-only"> to</span>
                </Link>
              </div>
              {node(flow.to)}
            </li>
          );
        })}
      </ul>
      <p className="muted small">Worked out from balance changes: who lost and who gained.</p>
    </section>
  );
}
