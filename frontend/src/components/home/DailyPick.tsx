import { Link } from 'react-router-dom';
import { fetchDaily } from '../../lib/api';
import { formatUsd, shortId } from '../../lib/format';
import { useFetch } from '../../lib/useFetch';

export default function DailyPick() {
  // an extra: if the feed and the node both fail, the page simply goes without it
  const { data } = useFetch(fetchDaily, []);
  if (!data) return null;
  return (
    <section className="home-section" aria-labelledby="daily-heading">
      <h2 id="daily-heading" className="label">
        Transaction of the day
      </h2>
      <Link to={`/tx/${data.signature}`} className="neu-raised neu-press card daily">
        <span className="tile-value">
          {Number(data.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} {data.symbol}
        </span>
        {data.usd !== null && <span className="muted">≈ {formatUsd(data.usd)}</span>}
        <span className="mono small">{shortId(data.signature)}</span>
        <span className="muted small">The biggest transfer found today in a public feed of moves over $100,000. Tap to read what happened.</span>
      </Link>
    </section>
  );
}
