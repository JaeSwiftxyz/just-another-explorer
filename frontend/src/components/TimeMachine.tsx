import { motion, useInView } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { apiErrorMessage, fetchAt, type AtResponse } from '../lib/api';
import { flowAmount } from '../lib/flow';
import { formatUsd, niceDay } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import CountUp from './CountUp';
import Skeleton from './Skeleton';
import TokenBadge from './TokenBadge';

const DAY = 86400;
const iso = (day: number) => new Date(day * DAY * 1000).toISOString().slice(0, 10);

function Held({ data }: { data: AtResponse }) {
  if (!data.used) {
    return (
      <p className="tm-value">
        Not used yet. <span className="muted small">{data.born ? `Its first transaction was on ${niceDay(data.born)}.` : 'It has no transactions at all.'}</span>
      </p>
    );
  }
  const change = data.then_usd > 0 ? ((data.now_usd - data.then_usd) / data.then_usd) * 100 : null;
  const max = Math.max(0.01, ...data.holdings.map((h) => h.then_usd ?? 0));
  return (
    <>
      <p className="tm-value">
        <strong>
          <CountUp value={data.then_usd === 0 ? '$0' : formatUsd(data.then_usd)} />
        </strong>{' '}
        <span className="muted">that day</span>
      </p>
      {data.now_usd > 0 && data.then_usd > 0 && (
        <p>
          The same coins would be worth <strong className={data.now_usd >= data.then_usd ? 'perp-up' : 'perp-down'}>{formatUsd(data.now_usd)}</strong> today
          {change !== null && Math.abs(change) >= 0.1 && ` (${change > 0 ? '+' : '−'}${Math.abs(change).toFixed(1)}%)`}.
        </p>
      )}
      <ul className="tm-rows">
        {data.holdings.slice(0, 12).map((h, i) => (
          <motion.li key={h.token.mint} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
            <TokenBadge token={h.token} />
            <span className="holder-track" aria-hidden="true">
              <motion.span className="holder-bar" initial={{ width: 0 }} animate={{ width: `${((h.then_usd ?? 0) / max) * 100}%` }} transition={{ duration: 0.7, delay: i * 0.04, ease: 'easeOut' }} />
            </span>
            <span className="amount">
              {flowAmount(h.amount)}
              <span className="usd"> {h.then_usd === null ? 'no price that day' : `≈ ${formatUsd(h.then_usd)}`}</span>
            </span>
          </motion.li>
        ))}
      </ul>
      {data.holdings.length === 0 && <p className="muted">It held no SOL or verified tokens.</p>}
      <p className="muted small">
        Read from the balances its transactions left behind, at the end of the day (UTC).
        {data.holdings.length > 12 && ` ${data.holdings.length - 12} smaller holdings are not listed.`}
        {data.hidden > 0 && ` ${data.hidden} unverified token${data.hidden === 1 ? '' : 's'} left out.`}
        {!data.complete && ' This wallet is very busy, so a token it had not touched for a long time could be missing.'} Staked SOL and money in apps are not included.
      </p>
    </>
  );
}

function Machine({ address }: { address: string }) {
  const today = Math.floor(Date.now() / 1000 / DAY);
  const [day, setDay] = useState(today - 30);
  const [chosen, setChosen] = useState(day);
  const { data, error, loading, reload } = useFetch(() => fetchAt(address, iso(chosen)), [address, chosen]);
  const [last, setLast] = useState<AtResponse | null>(null);
  useEffect(() => {
    if (data) setLast(data);
  }, [data]);
  // dragging asks for nothing until the handle rests
  useEffect(() => {
    const timer = setTimeout(() => setChosen(day), 450);
    return () => clearTimeout(timer);
  }, [day]);
  const born = last?.born ? Math.floor(last.born / DAY) : today - 365;
  const jumps = ([['First day', born], ['A year ago', today - 365], ['6 months ago', today - 182], ['A month ago', today - 30], ['Today', today]] as const).filter(([, d]) => d >= born);
  const shown = data ?? last;
  return (
    <>
      <div className="tm-dial">
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="28" />
          <path d="M32 8v5M32 51v5M8 32h5M51 32h5" />
          <path d="M32 34V17" className="tm-hand" style={{ transform: `rotate(${(day - today) * 12}deg)` }} />
          <path d="M32 34V23" className="tm-hand" style={{ transform: `rotate(${day - today}deg)` }} />
        </svg>
        <label>
          <span className="tm-date">{niceDay(day * DAY)}</span>
          <input type="range" min={Math.min(born, today - 1)} max={today} value={day} onChange={(e) => setDay(Number(e.target.value))} aria-valuetext={niceDay(day * DAY)} aria-label="Day to look at" />
        </label>
        <input type="date" value={iso(day)} min={iso(Math.min(born, today - 1))} max={iso(today)} aria-label="Type a date" onChange={(e) => e.target.value && setDay(Math.min(today, Math.floor(Date.parse(e.target.value) / 1000 / DAY)))} />
      </div>
      <div className="examples tm-jumps">
        {jumps.map(([name, d]) => (
          <button key={name} type="button" className="button" aria-pressed={d === day} onClick={() => setDay(d)}>
            {name}
          </button>
        ))}
      </div>
      {error ? (
        <p className="muted small">
          {apiErrorMessage(error.code, error.status)}{' '}
          <button type="button" className="link-button" onClick={reload}>
            Retry
          </button>
        </p>
      ) : shown ? (
        <div className={loading || day !== chosen ? 'tm-held rewinding' : 'tm-held'} aria-busy={loading}>
          <Held data={shown} />
        </div>
      ) : (
        <Skeleton lines={3} />
      )}
    </>
  );
}

export default function TimeMachine({ address }: { address: string }) {
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true });
  return (
    <section ref={ref} className="neu-raised card time-machine" aria-labelledby="tm-heading">
      <h2 id="tm-heading" className="label">
        Time machine
      </h2>
      <p>Pick a day and see what this wallet held.</p>
      {seen ? <Machine key={address} address={address} /> : <Skeleton lines={3} />}
    </section>
  );
}
