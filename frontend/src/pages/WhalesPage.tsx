import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import CountUp from '../components/CountUp';
import ErrorPanel from '../components/ErrorPanel';
import { Coin } from '../components/MoneyFlow';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import { fetchWhales, type Whale, type WhaleEnd } from '../lib/api';
import { formatUsd, shortId, timeAgo } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';
import { tide, TIDE_LABEL, tideOf, whaleLine } from '../lib/whales';

const FLOORS = [
  [100_000, '$100k+'],
  [1_000_000, '$1m+'],
  [10_000_000, '$10m+'],
] as const;
const POLL_MS = 30_000;

/** Bubble size grows with the money, gently: $100k is 40px, $100m is 100px. */
const size = (usd: number) => Math.round(Math.min(100, 40 + Math.max(0, Math.log10(usd / 100_000)) * 20));

function Move({ move, names }: { move: Whale; names: Record<string, string> }) {
  const end = (e: WhaleEnd, first: boolean) => (
    <Link to={`/address/${e.address}`} className="hl address">
      {names[e.address] ?? (e.name || `${first ? 'Wallet' : 'wallet'} ${shortId(e.address)}`)}
    </Link>
  );
  const line = whaleLine(move);
  const way = tideOf(move);
  return (
    <motion.li layout className="neu-raised card whale" initial={{ opacity: 0, y: -24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 22 }}>
      <span className="whale-bubble" style={{ width: size(move.usd), height: size(move.usd) }} aria-hidden="true">
        <Coin mint={move.mint} token={move.token} size={Math.round(size(move.usd) * 0.6)} />
      </span>
      <div>
        <p className="whale-line">{line.split(/(\{from\}|\{to\})/).map((part, i) => (part === '{from}' ? <span key={i}>{end(move.from, line.startsWith('{from}'))}</span> : part === '{to}' ? <span key={i}>{end(move.to, false)}</span> : part))}</p>
        <p className="muted small">
          <span className={`whale-way ${way}`}>{TIDE_LABEL[way]}</span> · {move.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} {move.symbol} · {timeAgo(move.time)} · <Link to={`/tx/${move.signature}`}>See what happened</Link>
        </p>
      </div>
    </motion.li>
  );
}

export default function WhalesPage() {
  usePageMeta('Whale feed · Just Another Explorer', 'The biggest Solana transfers as they happen, in plain English.');
  const [floor, setFloor] = useState<number>(FLOORS[0][0]);
  const { data, error, loading, reload } = useFetch(() => fetchWhales(floor), [floor]);
  const names = useNicknames();
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(reload, POLL_MS);
    return () => clearTimeout(timer);
  }, [loading, reload]);
  const water = tide(data?.moves ?? []);
  const share = water.in + water.out > 0 ? (water.in / (water.in + water.out)) * 100 : 50;
  const oldest = data?.moves[data.moves.length - 1];
  return (
    <PageTransition>
      <h1>Whale feed</h1>
      <p className="muted swap-intro">Big money moving on Solana, in plain English. New moves appear by themselves.</p>
      <div className="chart-range whale-floors" role="group" aria-label="Smallest transfer to show">
        {FLOORS.map(([value, label]) => (
          <button key={value} type="button" className={floor === value ? 'range-btn active' : 'range-btn'} aria-pressed={floor === value} onClick={() => setFloor(value)}>
            {label}
          </button>
        ))}
      </div>
      {error && !data ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton lines={6} />
      ) : data.moves.length === 0 ? (
        <p>No transfers that big have been found lately.</p>
      ) : (
        <>
          <section className="neu-raised card tide" aria-label="Money into and out of exchanges">
            <p>
              <span className="muted small">Into exchanges</span>
              <strong>
                <CountUp value={water.in === 0 ? '$0' : formatUsd(water.in)} />
              </strong>
            </p>
            <p>
              <span className="muted small">Out of exchanges</span>
              <strong>
                <CountUp value={water.out === 0 ? '$0' : formatUsd(water.out)} />
              </strong>
            </p>
            <span className="tide-bar" aria-hidden="true">
              <motion.i animate={{ width: `${share}%` }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
            </span>
            <p className="muted small">Across the {data.moves.length} moves below{oldest && `, going back ${timeAgo(oldest.time).replace(' ago', '')}`}. People often send coins to an exchange to sell, but not always.</p>
          </section>
          <ul className="whales">
            <AnimatePresence initial={false}>
              {data.moves.map((m) => (
                <Move key={m.signature + m.mint} move={m} names={names} />
              ))}
            </AnimatePresence>
          </ul>
          <p className="muted small">From Farbeam’s public feed, which watches exchange wallets and samples a block every 30 seconds. It finds many large transfers, not every one. Wallets with no name are simply unknown.</p>
        </>
      )}
    </PageTransition>
  );
}
