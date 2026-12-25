import { useWallets } from '@wallet-standard/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchAddress, fetchPositions } from '../../lib/api';
import { formatUsd, shortId } from '../../lib/format';
import { useNicknames } from '../../lib/nicknames';
import { localStore } from '../../lib/recent';
import { useFetch } from '../../lib/useFetch';
import { solanaWallets } from '../../lib/wallets';
import { readWatchlist } from '../../lib/watchlist';

function WalletTotal({ address }: { address: string }) {
  // same figure as the wallet page: SOL and tokens plus the value of any perps accounts
  const { data, error } = useFetch(async () => {
    const [wallet, positions] = await Promise.all([fetchAddress(address), fetchPositions(address).catch(() => null)]);
    const perps = positions?.perps_value_usd ?? 0;
    const total = wallet.total_usd === null && perps === 0 ? null : (wallet.total_usd ?? 0) + perps;
    return {
      total,
      holdings: wallet.holdings.filter((h) => h.token.known && h.usd !== null).slice(0, 3),
      positions: positions?.positions ?? [],
    };
  }, [address]);
  return (
    <div className="wallet-glance">
      <Link to={`/address/${address}`} className="row">
        <strong>My wallet</strong>
        <span className="mono">{shortId(address)}</span>
        <span className="amount">{data ? (data.total !== null ? formatUsd(data.total) : '—') : error ? 'unavailable' : '…'}</span>
      </Link>
      {data && data.holdings.length > 0 && (
        <p className="muted small">
          Top tokens:{' '}
          {data.holdings.map((h, i) => (
            <span key={h.mint}>
              {i > 0 && ' · '}
              <Link to={`/token/${h.mint}`} className="hl">
                {h.token.symbol}
              </Link>{' '}
              {formatUsd(h.usd)}
            </span>
          ))}
        </p>
      )}
      {data && data.positions.length > 0 && (
        <ul className="glance-perps">
          {data.positions.map((p, i) => (
            <li key={p.key + i} className="small">
              <span className={p.side === 'long' ? 'perp-side long' : 'perp-side short'}>{p.side.toUpperCase()}</span>{' '}
              {p.market}
              {p.leverage !== null && ` ${p.leverage}x`} · {p.venue}
              {p.pnl_usd !== null && (
                <strong className={p.pnl_usd >= 0 ? 'perp-up' : 'perp-down'}>
                  {' '}
                  {p.pnl_usd >= 0 ? '+' : '−'}
                  {formatUsd(Math.abs(p.pnl_usd))}
                </strong>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function YourStuff() {
  const address = solanaWallets(useWallets()).find((w) => w.accounts.length > 0)?.accounts[0].address;
  const [watched] = useState(() => readWatchlist(localStore()).slice(0, 5));
  const nicknames = useNicknames();
  if (!address && watched.length === 0) return null;
  return (
    <section className="home-section" aria-labelledby="yours-heading">
      <h2 id="yours-heading" className="label">
        Your stuff
      </h2>
      <ul className="neu-raised card rows">
        {address && (
          <li>
            <WalletTotal address={address} />
          </li>
        )}
        {watched.map((item) => (
          <li key={item.kind + item.id}>
            <Link to={`/${item.kind}/${item.id}`} className="row">
              <span className="label">{item.kind}</span>
              <span>{nicknames[item.id] ?? (item.label || shortId(item.id))}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
