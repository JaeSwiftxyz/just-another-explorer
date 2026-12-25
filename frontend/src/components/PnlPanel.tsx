import { motion, useInView } from 'motion/react';
import { useRef } from 'react';
import { fetchPnl, type PnlRow, type SoldRow } from '../lib/api';
import { flowAmount } from '../lib/flow';
import { formatUsd, utcTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import CountUp from './CountUp';
import Skeleton from './Skeleton';
import TokenBadge from './TokenBadge';

const signedUsd = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n) < 0.005 ? '$0.00' : formatUsd(Math.abs(n))}`;
const tone = (n: number) => (n >= 0 ? 'perp-up' : 'perp-down');

function Row({ row, max, i }: { row: PnlRow; max: number; i: number }) {
  const share = (Math.abs(row.total) / max) * 50;
  return (
    <li className="pnl-row">
      <TokenBadge token={row.token} />
      <span className="pnl-bar" aria-hidden="true">
        <motion.span
          style={{ background: row.total >= 0 ? 'var(--up)' : 'var(--down)', [row.total >= 0 ? 'left' : 'right']: '50%' }}
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(1, share)}%` }}
          transition={{ duration: 0.7, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
        />
      </span>
      <strong className={tone(row.total)}>{signedUsd(row.total)}</strong>
      <span className="muted small pnl-detail">
        {row.spent > 0 && `Bought ${formatUsd(row.spent)} over ${row.trades} trade${row.trades === 1 ? '' : 's'}`}
        {Number(row.held) > 0 && row.value !== null && `${row.spent > 0 ? ' · ' : ''}still holds ${flowAmount(Number(row.held))}, cost ${formatUsd(row.cost)}, now ${formatUsd(row.value)}`}
        {Number(row.held) > 0 && row.value === null && ` · still holds ${flowAmount(Number(row.held))}, but there is no price for it right now`}
        {row.closed !== 0 && ` · ${signedUsd(row.closed)} from selling`}
        {row.partial && ' · part of it was bought earlier or sent here, so its cost is unknown and left out'}
      </span>
    </li>
  );
}

/** What the wallet sold, against what the same tokens would fetch today. */
function Held({ rows }: { rows: SoldRow[] }) {
  const missed = rows.reduce((n, r) => n + r.diff, 0);
  const max = Math.max(0.01, ...rows.flatMap((r) => [r.got, r.now]));
  return (
    <div className="held">
      <h3>What if it had held?</h3>
      <p className="held-sum">
        {missed >= 0 ? 'Holding would have made ' : 'Selling saved '}
        <strong className={missed >= 0 ? 'perp-down' : 'perp-up'}>
          <CountUp value={Math.abs(missed) < 0.005 ? '$0.00' : formatUsd(Math.abs(missed))} />
        </strong>
        {missed >= 0 ? ' more than selling did.' : ' compared with holding.'}
      </p>
      <ul className="held-list">
        {rows.map((r, i) => (
          <li key={r.token.mint}>
            <TokenBadge token={r.token} />
            <span className="held-bars" aria-hidden="true">
              <motion.i initial={{ width: 0 }} whileInView={{ width: `${Math.max(1, (r.got / max) * 100)}%` }} viewport={{ once: true }} transition={{ duration: 0.7, delay: i * 0.05 }} />
              <motion.i className="now" initial={{ width: 0 }} whileInView={{ width: `${Math.max(1, (r.now / max) * 100)}%` }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.15 + i * 0.05 }} />
            </span>
            <span className="small">
              Sold {flowAmount(Number(r.amount))} for {formatUsd(r.got)}. Worth {formatUsd(r.now)} now.
            </span>
          </li>
        ))}
      </ul>
      <p className="muted small">Top bar: what the sale brought in that day. Bottom bar: the same tokens at today’s price. It does not count what was done with the money afterwards.</p>
    </div>
  );
}

function Loaded({ address }: { address: string }) {
  const { data, error, reload } = useFetch(() => fetchPnl(address), [address]);
  if (error) {
    return (
      <p className="muted small">
        Could not read this wallet’s trades right now.{' '}
        <button type="button" className="link-button" onClick={reload}>
          Retry
        </button>
      </p>
    );
  }
  if (!data) return <Skeleton lines={3} />;
  if (data.tokens.length === 0) return <p className="muted small">No token trades in its newest {data.sampled} transactions.</p>;
  const max = Math.max(0.01, ...data.tokens.map((t) => Math.abs(t.total)));
  return (
    <>
      <p className="chart-readout">
        <strong className={tone(data.total)}>{signedUsd(data.total)}</strong>
        <span className="muted small">across {data.tokens.length} token{data.tokens.length === 1 ? '' : 's'}</span>
      </p>
      <ul className="pnl-list">
        {data.tokens.map((row, i) => (
          <Row key={row.token.mint} row={row} max={max} i={i} />
        ))}
      </ul>
      <p className="muted small">
        Covers the newest {data.sampled} transactions{data.since !== null && `, back to ${utcTime(data.since).slice(0, 10)}`}
        {data.more && ', not the wallet’s whole history'}. Average cost, valued at the price when each trade happened. Perps trades and SOL itself are not included
        {data.unverified > 0 && `, nor ${data.unverified} unverified token${data.unverified === 1 ? '' : 's'}`}. Not tax advice.
      </p>
      {data.sold && data.sold.length > 0 && <Held rows={data.sold} />}
    </>
  );
}

/** Loads only once it is scrolled to: working out every trade is slow. */
export default function PnlPanel({ address }: { address: string }) {
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true });
  return (
    <section ref={ref} className="neu-raised card" aria-labelledby="pnl-heading">
      <h2 id="pnl-heading" className="label">
        Profit and loss by token
      </h2>
      {seen ? <Loaded address={address} /> : <Skeleton lines={3} />}
    </section>
  );
}
