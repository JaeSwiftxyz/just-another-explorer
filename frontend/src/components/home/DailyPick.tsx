import { Link } from 'react-router-dom';
import { fetchDaily } from '../../lib/api';
import { formatUsd, shortId } from '../../lib/format';
import { useFetch } from '../../lib/useFetch';

export default function DailyPick() {
  // an extra: if the node will not give up a block, the page simply goes without it
  const { data } = useFetch(fetchDaily, []);
  if (!data) return null;
  return (
    <section className="home-section" aria-labelledby="daily-heading">
      <h2 id="daily-heading" className="label">
        Transaction of the day
      </h2>
      <Link to={`/tx/${data.signature}`} className="neu-raised neu-press card daily">
        <span className="tile-value">{Number(data.sol).toLocaleString('en-US', { maximumFractionDigits: 2 })} SOL</span>
        {data.usd !== null && <span className="muted">≈ {formatUsd(data.usd)}</span>}
        <span className="mono small">{shortId(data.signature)}</span>
        <span className="muted small">The largest SOL movement in a small sample of blocks from {data.date}. Tap to read what happened.</span>
      </Link>
    </section>
  );
}
