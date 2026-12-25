import { motion, useInView } from 'motion/react';
import { useRef, useState } from 'react';
import { fetchWeek, type WeekResponse, type WeekSide } from '../lib/api';
import { flowAmount } from '../lib/flow';
import { formatUsd, utcTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import CountUp from './CountUp';
import FlagList from './FlagList';
import Skeleton from './Skeleton';
import TokenBadge from './TokenBadge';

const usd = (n: number) => (n === 0 ? '$0' : formatUsd(n));
const dayName = (t: number) => new Date(t * 1000).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });

function Side({ title, total, rows, tone }: { title: string; total: number; rows: WeekSide[]; tone: string }) {
  return (
    <div>
      <h3 className="muted small">{title}</h3>
      <p className={`week-total ${tone}`}>
        <CountUp value={usd(total)} />
      </p>
      <ul className="week-tokens">
        {rows.map((r) => (
          <li key={r.token.mint}>
            <TokenBadge token={r.token} />
            <span className="amount">
              {flowAmount(Number(r.amount))}
              {r.usd !== null && <span className="usd"> ≈ {formatUsd(r.usd)}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Week({ data }: { data: WeekResponse }) {
  const [at, setAt] = useState<number | null>(null);
  if (data.tx_count === 0) return <p>Nothing happened in this wallet in the last seven days.</p>;
  const top = Math.max(0.01, ...data.days.flatMap((d) => [d.in, d.out]));
  const day = at === null ? null : data.days[at];
  return (
    <>
      {data.more && <p className="swap-warn week-more">This wallet is too busy to read a whole week. These figures only go back to {utcTime(data.read_from)}.</p>}
      <p className="chart-readout" aria-live="polite">
        {day && at !== null ? (
          <>
            <strong>{dayName(data.since + (at + 0.5) * 86400)}</strong> · in {usd(day.in)} · out {usd(day.out)} · {day.count} transaction{day.count === 1 ? '' : 's'}
          </>
        ) : (
          <>
            {data.more ? 'Newest ' : ''}
            {data.tx_count.toLocaleString('en-US')} transaction{data.tx_count === 1 ? '' : 's'} · {data.swaps} swap{data.swaps === 1 ? '' : 's'} · {data.fees_sol} SOL in fees
          </>
        )}
      </p>
      <ol className="week-days" onPointerLeave={() => setAt(null)}>
        {data.days.map((d, i) => (
          <li key={i} tabIndex={0} className={at === i ? 'on' : ''} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} aria-label={`${dayName(data.since + (i + 0.5) * 86400)}: in ${usd(d.in)}, out ${usd(d.out)}`}>
            <span className="week-up">
              <motion.i initial={{ height: 0 }} animate={{ height: `${(d.in / top) * 100}%` }} transition={{ duration: 0.7, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }} />
            </span>
            <span className="week-down">
              <motion.i initial={{ height: 0 }} animate={{ height: `${(d.out / top) * 100}%` }} transition={{ duration: 0.7, delay: 0.2 + i * 0.06, ease: [0.16, 1, 0.3, 1] }} />
            </span>
            <span className="muted small">{dayName(data.since + (i + 0.5) * 86400)}</span>
          </li>
        ))}
      </ol>
      <div className="week-sides">
        <Side title="Came in" total={data.in_usd} rows={data.in} tone="perp-up" />
        <Side title="Went out" total={data.out_usd} rows={data.out} tone="perp-down" />
      </div>
      <h3>Anything odd?</h3>
      {data.odd.length === 0 ? <p>Nothing stood out in what we can check. That is not a promise that all is well.</p> : <FlagList flags={data.odd} />}
      <p className="muted small">Swaps are counted but left out of the in and out totals. Verified tokens only, at today’s prices. Failed transactions are not counted.</p>
    </>
  );
}

export default function WeekPanel({ address }: { address: string }) {
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true });
  const { data, error, reload } = useFetch(() => (seen ? fetchWeek(address) : new Promise<WeekResponse>(() => {})), [address, seen]);
  return (
    <section ref={ref} className="neu-raised card week" aria-labelledby="week-heading">
      <h2 id="week-heading" className="label">
        This week
      </h2>
      {data ? (
        <Week data={data} />
      ) : error ? (
        <p className="muted small">
          Could not read this week right now.{' '}
          <button type="button" className="link-button" onClick={reload}>
            Retry
          </button>
        </p>
      ) : (
        <Skeleton lines={3} />
      )}
    </section>
  );
}
