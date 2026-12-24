import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchNfts, type NftItem } from '../lib/api';
import { shortId } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import Monogram from './Monogram';
import Skeleton from './Skeleton';

function Grid({ nfts, total }: { nfts: NftItem[]; total: number }) {
  if (nfts.length === 0) return <p className="muted">No NFTs found for this wallet.</p>;
  return (
    <>
      <ul className="nft-grid">
        {nfts.map((n) => (
          <li key={n.id} className="neu-inset nft-tile">
            {n.image ? <img src={n.image} alt="" loading="lazy" className="nft-image" /> : <Monogram text={n.name.slice(0, 1)} seed={n.id} size={64} />}
            <strong title={n.name}>{n.name}</strong>
            <span className="muted small">
              {n.collection ? `Collection ${shortId(n.collection)}` : 'No collection'}
              {n.compressed ? ' · compressed' : ''}
            </span>
          </li>
        ))}
      </ul>
      {total > nfts.length && <p className="muted small">Showing {nfts.length} of {total.toLocaleString('en-US')} NFTs.</p>}
    </>
  );
}

function Loaded({ address }: { address: string }) {
  const { data, error, reload } = useFetch(() => fetchNfts(address), [address]);
  if (error) {
    return (
      <>
        <p className="muted small">NFTs could not be loaded right now.</p>
        <button type="button" className="neu-raised neu-press button" onClick={reload}>
          Try again
        </button>
      </>
    );
  }
  return data ? <Grid nfts={data.nfts} total={data.total} /> : <Skeleton lines={3} />;
}

export default function WalletNfts({ address }: { address: string }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="neu-raised card wallet-nfts" aria-labelledby="wallet-nfts-heading">
      <h2 id="wallet-nfts-heading" className="label">
        NFTs
      </h2>
      {open === address ? (
        <Loaded address={address} />
      ) : (
        <button type="button" className="neu-raised neu-press button" onClick={() => setOpen(address)}>
          Show NFTs
        </button>
      )}
    </section>
  );
}
