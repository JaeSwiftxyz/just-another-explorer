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
    return wallet.total_usd === null && perps === 0 ? null : (wallet.total_usd ?? 0) + perps;
  }, [address]);
  return (
    <Link to={`/address/${address}`} className="row">
      <strong>My wallet</strong>
      <span className="mono">{shortId(address)}</span>
      <span className="amount">{data !== null ? formatUsd(data) : error ? 'unavailable' : '…'}</span>
    </Link>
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
