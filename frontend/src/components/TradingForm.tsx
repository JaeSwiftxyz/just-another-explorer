import type { TradingForm as Trading } from '../lib/api';
import { formatUsd } from '../lib/format';

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${formatUsd(Math.abs(v))}`;

export default function TradingForm({ trading }: { trading?: Trading }) {
  if (!trading || trading.sampled === 0) return null;
  return (
    <section className="neu-raised card" aria-labelledby="trading-form-heading">
      <h2 id="trading-form-heading" className="label">
        Trading form
      </h2>
      <ul className="story-facts">
        <li>
          <span className="muted small">Swaps</span>
          <strong>{trading.swaps}</strong>
          <span className="muted small">in the newest {trading.sampled} transactions</span>
        </li>
        <li>
          <span className="muted small">Tokens traded</span>
          <strong>{trading.tokens_traded}</strong>
          <span className="muted small">verified tokens moved</span>
        </li>
        <li>
          <span className="muted small">Closed 1000x trades</span>
          <strong>{trading.closed_trades}</strong>
          <span className="muted small">
            {trading.closed_trades === 0 ? 'none in the recent list' : `${trading.wins} win${trading.wins === 1 ? '' : 's'} · ${trading.losses} loss${trading.losses === 1 ? '' : 'es'}`}
          </span>
        </li>
        {trading.closed_trades > 0 && (
          <li>
            <span className="muted small">Realised P&amp;L</span>
            <strong className={trading.total_usd >= 0 ? 'perp-up' : 'perp-down'}>{signed(trading.total_usd)}</strong>
            <span className="muted small">
              {trading.best_usd !== null && `best ${signed(trading.best_usd)}`}
              {trading.worst_usd !== null && ` · worst ${signed(trading.worst_usd)}`}
            </span>
          </li>
        )}
      </ul>
      <p className="muted small">Based on the same recent history as the list below. Spot-token profit is not included.</p>
    </section>
  );
}
