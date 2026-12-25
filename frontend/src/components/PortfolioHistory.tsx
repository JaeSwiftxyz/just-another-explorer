import { useState } from 'react';
import { fetchPortfolioHistory } from '../lib/api';
import { formatUsd, utcTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import LineChart from './LineChart';

/** Rough portfolio value over the recent indexed transactions, valued at today's prices. */
export default function PortfolioHistory({ address }: { address: string }) {
  const { data, error, reload } = useFetch(() => fetchPortfolioHistory(address), [address]);
  const [at, setAt] = useState<number | null>(null);
  const points = data?.points ?? [];
  const closes = points.map((p) => p.usd);
  const latest = closes[closes.length - 1];
  const first = closes[0];
  const change = latest !== undefined && first !== undefined && closes.length > 1 ? latest - first : null;
  const hovered = at === null ? undefined : points[at];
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
          <p className="chart-readout" aria-live="polite">
            <strong>{formatUsd(hovered ? hovered.usd : latest)}</strong>{' '}
            {!hovered && change !== null && (
              <span className={change >= 0 ? 'perp-up' : 'perp-down'}>
                {change >= 0 ? '+' : '−'}
                {formatUsd(Math.abs(change))}
              </span>
            )}{' '}
            <span className="muted small">{hovered ? utcTime(hovered.t) : `${utcTime(points[0].t).slice(0, 10)} → now`}</span>
          </p>
          <LineChart values={closes} at={at} onAt={setAt} label="Portfolio value over recent transactions" />
          <div className="chart-axis muted small">
            <span>{utcTime(points[0].t).slice(0, 10)}</span>
            <span>{points.length - 1} recent transactions</span>
            <span>now</span>
          </div>
          <p className="muted small">
            A rough estimate: today’s holdings walked back through recent transfers and valued at today’s prices, so it ignores price moves and some token types.{' '}
            {data.perps === false
              ? 'Perps accounts could not be read just now, so money sent to them looks like a loss.'
              : 'Money in perps accounts is included, with its profit or loss shown when it comes out. Staked SOL is not.'}
          </p>
        </>
      )}
    </section>
  );
}
