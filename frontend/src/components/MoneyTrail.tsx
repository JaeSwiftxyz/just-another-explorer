import { fetchTrail } from '../lib/api';
import { useFetch } from '../lib/useFetch';
import Connections from './Connections';

/** Who this wallet deals with most, loaded on its own so tapping a wallet can lead straight to the next one. */
export default function MoneyTrail({ address }: { address: string }) {
  const { data, error } = useFetch(() => fetchTrail(address), [address]);
  const peers = data?.peers ?? [];
  return (
    <section className="neu-raised card trail-card" aria-labelledby="trail-heading">
      <h2 id="trail-heading" className="label">
        Follow the money
      </h2>
      {error && !data ? (
        <p className="muted small">Connections are unavailable right now.</p>
      ) : !data ? (
        <p className="muted small" role="status">
          Finding who this wallet deals with…
        </p>
      ) : peers.length === 0 ? (
        <p className="muted">
          No transfers with other wallets in its last {data.sampled} transaction{data.sampled === 1 ? '' : 's'}.
        </p>
      ) : (
        <>
          <p className="muted small trail-hint">
            {data.more ? `From the newest ${data.sampled} of its transactions.` : `From its last ${data.sampled} transaction${data.sampled === 1 ? '' : 's'}.`} Tap any wallet to open it and keep following.
          </p>
          <Connections peers={peers} />
        </>
      )}
    </section>
  );
}
