import { Link } from 'react-router-dom';
import { fetchPositions } from '../lib/api';
import { formatUsd, shortId, timeAgo } from '../lib/format';
import { useFetch } from '../lib/useFetch';

const usd = (v: number | null) => (v === null ? '—' : v >= 0.01 ? formatUsd(v) : `$${v.toPrecision(2)}`);

/** Open leveraged positions (1000x and Jupiter Perps), shown only when the wallet has some. */
export default function WalletPositions({ address }: { address: string }) {
  const { data } = useFetch(() => fetchPositions(address), [address]);
  const positions = data?.positions ?? [];
  if (positions.length === 0) return null;
  return (
    <section className="neu-raised card wallet-positions" aria-labelledby="positions-heading">
      <h2 id="positions-heading" className="label">
        Open perps trades
      </h2>
      <ul className="perp-list">
        {positions.map((p, i) => (
          <li key={p.key + i} className="perp-row">
            <span className={p.side === 'long' ? 'perp-side long' : 'perp-side short'}>{p.side.toUpperCase()}</span>
            <span className="perp-main">
              <strong>
                {p.market}
                {p.leverage !== null && ` · ${p.leverage}x`}
              </strong>
              <span className="muted small">
                {p.venue} · size {usd(p.notional_usd)} · margin {usd(p.collateral_usd)}
                {p.entry_price !== null && ` · entry $${p.entry_price.toLocaleString('en-US', { maximumSignificantDigits: 6 })}`}
              </span>
            </span>
            <span className="perp-right">
              {p.pnl_usd !== null && <strong className={p.pnl_usd >= 0 ? 'perp-up' : 'perp-down'}>{p.pnl_usd >= 0 ? '+' : '−'}{usd(Math.abs(p.pnl_usd))}</strong>}
              {p.time > 0 && <span className="muted small">{timeAgo(p.time)}</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted small">
        Open leveraged positions found for this wallet. 1000x positions are read from the chain; Jupiter Perps positions from its public API.{' '}
        <Link to="/learn/what-is-a-token">Leverage magnifies both gains and losses.</Link>
      </p>
    </section>
  );
}
