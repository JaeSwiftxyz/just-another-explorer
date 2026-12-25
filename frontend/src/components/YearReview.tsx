import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { fetchYear, type YearResponse } from '../lib/api';
import { formatUsd, shortId } from '../lib/format';
import { downloadRecap } from '../lib/recapImage';
import { shareUrl } from '../lib/share';
import { useFetch } from '../lib/useFetch';
import CountUp from './CountUp';
import FullScreen from './FullScreen';
import { Coin } from './MoneyFlow';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (i: number) => new Date(Date.UTC(2026, i, 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
const niceDay = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

function slides(data: YearResponse, address: string): ReactNode[] {
  const count = `${data.tx_count.toLocaleString('en-US')}${data.complete ? '' : '+'}`;
  const top = Math.max(1, ...data.months);
  const best = data.months.indexOf(top);
  const tiles: [string, string][] = [
    ['Transactions', count],
    ['Active days', String(data.active_days)],
    ['Longest streak', plural(data.streak, 'day')],
    ['Busiest month', monthName(best)],
    ['Top token', data.tokens[0]?.token.symbol ?? '—'],
    ['Biggest move', data.biggest ? formatUsd(data.biggest.usd) : '—'],
  ];
  const known = tiles.filter(([, value]) => value !== '—');
  return [
    <>
      <p>In {data.year}, this wallet made</p>
      <strong className="year-big">
        <CountUp value={count} />
      </strong>
      <p>transactions on Solana{data.failed > 0 && `, and ${data.failed.toLocaleString('en-US')} of them failed`}.</p>
    </>,
    <>
      <p>
        <strong>{monthName(best)}</strong> was its busiest month.
      </p>
      <ol className="year-months" aria-label="Transactions each month">
        {data.months.map((n, i) => (
          <li key={i} className={i === best ? 'best' : ''} aria-label={`${MONTHS[i]}: ${n}`}>
            <span className="small">{n > 0 ? n.toLocaleString('en-US') : ''}</span>
            <motion.i initial={{ height: 0 }} animate={{ height: `${(n / top) * 100}%` }} transition={{ duration: 0.8, delay: 0.15 + i * 0.06, ease: [0.16, 1, 0.3, 1] }} />
            <span className="small">{MONTHS[i]}</span>
          </li>
        ))}
      </ol>
    </>,
    <>
      <p>It was active on</p>
      <strong className="year-big">
        <CountUp value={String(data.active_days)} />
      </strong>
      <p>
        days, with a longest streak of <strong>{plural(data.streak, 'day')}</strong> in a row.
      </p>
      {data.busiest && (
        <p className="muted">
          The busiest was {niceDay(data.busiest.date)}, with {plural(data.busiest.count, 'transaction')}.
        </p>
      )}
    </>,
    data.tokens.length > 0 && (
      <>
        <p>Lately it has traded these the most</p>
        <ol className="year-tokens">
          {data.tokens.map((t, i) => (
            <motion.li key={t.token.mint} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.25, type: 'spring', stiffness: 140, damping: 15 }}>
              <Coin mint={t.token.mint} token={t.token} size={i === 0 ? 96 : 68} />
              <strong>{t.token.symbol}</strong>
              <span className="muted">{plural(t.count, 'swap')}</span>
            </motion.li>
          ))}
        </ol>
        <p className="muted small">From its newest {plural(data.sampled, 'transaction')} this year.</p>
      </>
    ),
    data.biggest && (
      <>
        <p>Its biggest recent move was</p>
        <strong className="year-big">
          <CountUp value={formatUsd(data.biggest.usd)} />
        </strong>
        <p>
          <Link to={`/tx/${data.biggest.signature}`}>
            {Number(data.biggest.amount).toLocaleString('en-US')} {data.biggest.symbol}
          </Link>{' '}
          at today’s price.
        </p>
      </>
    ),
    <>
      <p>
        {shortId(address)} in {data.year}
      </p>
      <ul className="recap-grid">
        {known.map(([label, value]) => (
          <li key={label} className="neu-inset">
            <span className="muted small">{label}</span>
            <strong>{value}</strong>
          </li>
        ))}
      </ul>
      <p className="year-actions">
        <button type="button" className="button primary" onClick={() => downloadRecap(`My ${data.year} on Solana`, shortId(address), known)}>
          Download image
        </button>
        <a className="button share-button" href={shareUrl(`My ${data.year} on Solana: ${count} transactions over ${data.active_days} days.`, window.location.origin + window.location.pathname)} target="_blank" rel="noopener noreferrer">
          Share on X
        </a>
      </p>
      <p className="muted small">
        {!data.complete && `This wallet is so busy that only its newest ${data.tx_count.toLocaleString('en-US')} transactions of the year were counted. `}
        {data.sampled > 0 ? `Top token and biggest move come from its newest ${plural(data.sampled, 'transaction')}.` : 'Its tokens and biggest move could not be read just now.'}
      </p>
    </>,
  ].filter(Boolean) as ReactNode[];
}

function Show({ address, onClose }: { address: string; onClose: () => void }) {
  const { data, error, reload } = useFetch(() => fetchYear(address), [address]);
  const [at, setAt] = useState(0);
  const all = data && data.tx_count > 0 ? slides(data, address) : [];
  const go = (by: number) => setAt((i) => Math.max(0, Math.min(all.length - 1, i + by)));
  return (
    <FullScreen label="Year in review" onClose={onClose} onStep={go}>
      {error ? (
        <div className="year-slide">
          <p>Could not read this wallet’s year right now.</p>
          <button type="button" className="button" onClick={reload}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <div className="year-slide" role="status">
          <span className="year-wait" aria-hidden="true" />
          <p>Reading a year of transactions. This can take 20 seconds.</p>
        </div>
      ) : all.length === 0 ? (
        <div className="year-slide">
          <p>No transactions in {data.year}.</p>
        </div>
      ) : (
        <>
          <ol className="replay-dots year-dots">
            {all.map((_, i) => (
              <li key={i}>
                <button type="button" className={i === at ? 'now' : i < at ? 'past' : ''} aria-label={`Slide ${i + 1} of ${all.length}`} aria-current={i === at ? 'step' : undefined} onClick={() => setAt(i)} />
              </li>
            ))}
          </ol>
          <AnimatePresence mode="wait">
            <motion.div key={at} className="year-slide" initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60 }} transition={{ duration: 0.3 }}>
              {all[at]}
            </motion.div>
          </AnimatePresence>
          <div className="replay-controls">
            <button type="button" className="button" disabled={at === 0} onClick={() => go(-1)}>
              Back
            </button>
            <button type="button" className="button primary" disabled={at === all.length - 1} onClick={() => go(1)}>
              Next
            </button>
          </div>
        </>
      )}
    </FullScreen>
  );
}

export default function YearReview({ address }: { address: string }) {
  const [open, setOpen] = useState(false);
  const now = new Date();
  return (
    <>
      <button type="button" className="button primary" onClick={() => setOpen(true)}>
        {now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear()} in review
      </button>
      {open && <Show address={address} onClose={() => setOpen(false)} />}
    </>
  );
}
