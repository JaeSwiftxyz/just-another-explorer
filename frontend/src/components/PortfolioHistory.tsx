import { fetchPortfolioHistory } from '../lib/api';
import { chartPath } from '../lib/chart';
import { formatUsd, utcTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';

const W = 600;
const H = 140;
const PAD = 8;

/** Rough portfolio value over the recent indexed transactions, valued at today's prices. */
export default function PortfolioHistory({ address }: { address: string }) {
  const { data, error, reload } = useFetch(() => fetchPortfolioHistory(address), [address]);
  const points = data?.points ?? [];
  const closes = points.map((p) => p.usd);
  const latest = closes[closes.length - 1];
  const first = closes[0];
  const change = latest !== undefined && first !== undefined && closes.length > 1 ? latest - first : null;
  return (
    <section className="neu-raised card portfolio-history" aria-labelledby="portfolio-history-heading">
      <h2 id="portfolio-history-heading" className="label">
        Portfolio over time
      </h2>
      {error ? (
        <p className="muted small">
          Chart unavailable right now. <button type="button" className="link-button" onClick={reload}>Retry</button>
        </p>
      ) : !data ? (
        <p className="muted small">Reading recent transfers…</p>
      ) : closes.length < 2 ? (
        <p className="muted small">Not enough recent transfers to draw a chart yet.</p>
      ) : (
        <>
          <p className="chart-readout">
            <strong>{formatUsd(latest)}</strong>{' '}
            {change !== null && (
              <span className={change >= 0 ? 'perp-up' : 'perp-down'}>
                {change >= 0 ? '+' : '−'}
                {formatUsd(Math.abs(change))}
              </span>
            )}{' '}
            <span className="muted small">
              {utcTime(points[0].t).slice(0, 10)} → now
            </span>
          </p>
          <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Portfolio value over recent transactions">
            <path d={chartPath(closes, W, H, PAD)} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <div className="chart-axis muted small">
            <span>{utcTime(points[0].t).slice(0, 10)}</span>
            <span>{points.length - 1} recent transactions</span>
            <span>now</span>
          </div>
          <p className="muted small">
            A rough estimate: today’s holdings walked back through recent transfers and valued at today’s prices, so it ignores price moves and some token types.
          </p>
        </>
      )}
    </section>
  );
}
