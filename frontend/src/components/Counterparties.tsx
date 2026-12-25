import { Link } from 'react-router-dom';
import type { Counterparty } from '../lib/api';
import { shortId } from '../lib/format';

export default function Counterparties({ list, names }: { list: Counterparty[]; names: Record<string, string> }) {
  if (list.length === 0) return null;
  return (
    <section className="neu-raised card" aria-labelledby="counterparties-heading">
      <h2 id="counterparties-heading" className="label">
        Frequent counterparties
      </h2>
      <ul className="rows">
        {list.map((c) => (
          <li key={c.address} className="row">
            <img src="/explorer/assets/logos/wallet.svg" alt="" width={20} height={20} />
            <Link to={`/address/${c.address}`} className="mono hl address">
              {names[c.address] ?? (c.name || shortId(c.address))}
            </Link>
            <span className="amount muted small">
              {c.count} transaction{c.count === 1 ? '' : 's'}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted small">Wallets and apps that sent to or received from this one most often in its recent history.</p>
    </section>
  );
}
