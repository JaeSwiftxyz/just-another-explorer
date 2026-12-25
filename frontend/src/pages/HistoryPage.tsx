import { motion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import { Coin } from '../components/MoneyFlow';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import { ApiRequestError, apiErrorMessage, fetchPast, type PastResponse, type PastRow } from '../lib/api';
import { niceDay, shortId } from '../lib/format';
import { findId } from '../lib/names';
import { useNicknames } from '../lib/nicknames';
import { pastCsv, pastLine, readAll } from '../lib/past';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

const SHOW = [
  ['', 'Everything'],
  ['swap', 'Swaps'],
  ['in', 'Received'],
  ['out', 'Sent'],
  ['failed', 'Failed'],
] as const;
const KEYS = ['show', 'from', 'to', 'token', 'with', 'order', 'spam'];
const MOST_PAGES = 100;
const MARK: Record<PastRow['kind'], string> = { swap: 'M7 8h10l-3-3M17 16H7l3 3', in: 'M12 5v13M6.5 12.500 12 18l5.500-5.500', out: 'M12 19V6M6.500 11.500 12 6l5.500 5.500', app: 'M12 7v5l3 2M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', failed: 'M7.500 7.500l9 9M16.500 7.500l-9 9' };
const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
const problemText = (e: unknown) => (e instanceof ApiRequestError ? apiErrorMessage(e.code, e.status) : 'Something went wrong. Try again.');

function Row({ row, wallet, names, delay }: { row: PastRow; wallet: string; names: Record<string, string>; delay: number }) {
  const coin = (row.kind === 'in' || row.kind === 'swap' ? row.in : row.out)[0];
  return (
    <motion.li initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay }}>
      <Link to={`/tx/${row.signature}`} state={{ wallet }} className={`past-row ${row.kind}`}>
        <span className="past-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d={MARK[row.kind]} />
          </svg>
        </span>
        <span className="past-text">
          <strong>{pastLine(row)}</strong>
          {row.with && (
            <span className="muted small">
              {row.kind === 'in' ? 'from' : 'to'} {names[row.with] ?? shortId(row.with)}
            </span>
          )}
        </span>
        {coin && <Coin mint={coin.token.mint} token={coin.token} size={24} />}
        <span className="muted small past-time">{row.time === null ? '' : clock(row.time)}</span>
      </Link>
    </motion.li>
  );
}

function List({ wallet, query, oldest }: { wallet: string; query: string; oldest: boolean }) {
  const first = useFetch(() => fetchPast(wallet, query), [wallet, query]);
  const nicknames = useNicknames();
  const [more, setMore] = useState<PastResponse[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  if (first.error) return first.error.status === 400 ? <p className="swap-warn">{problemText(first.error)}</p> : <ErrorPanel error={first.error} onRetry={first.reload} />;
  if (!first.data) return <Skeleton lines={8} />;
  const pages = [first.data, ...more];
  const last = pages[pages.length - 1];
  const names: Record<string, string> = Object.assign({}, ...pages.map((p) => p.names), nicknames);
  const hidden = pages.reduce((n, p) => n + p.hidden, 0);
  const reached = pages.reduce<number | null>((t, p) => p.reached ?? t, null);
  const days = new Map<string, { row: PastRow; i: number }[]>();
  pages.forEach((p) =>
    p.rows.forEach((row, i) => {
      const day = row.time === null ? 'No date recorded' : niceDay(row.time);
      days.set(day, [...(days.get(day) ?? []), { row, i }]);
    }),
  );

  async function next() {
    setBusy(true);
    setProblem('');
    try {
      const page = await fetchPast(wallet, `${query}&cursor=${last.cursor}`);
      setMore((list) => [...list, page]);
    } catch (e) {
      setProblem(problemText(e));
    }
    setBusy(false);
  }

  return (
    <>
      {days.size === 0 && <p className="neu-raised card">{last.cursor ? 'Nothing found yet.' : 'Nothing matches those choices.'}</p>}
      {[...days].map(([day, rows]) => (
        <section key={day} className="past-day">
          <h2>{day}</h2>
          <ul className="neu-raised card past-list">
            {rows.map(({ row, i }) => (
              <Row key={row.signature} row={row} wallet={wallet} names={names} delay={Math.min(i, 14) * 0.03} />
            ))}
          </ul>
        </section>
      ))}
      <div className="past-end" aria-live="polite">
        <p className="muted small">
          {last.cursor === null ? (oldest ? 'That is everything up to today or your end date.' : 'That is the very beginning, or your start date.') : reached !== null && `Read ${oldest ? 'up' : 'back'} to ${niceDay(reached)}.`}
          {hidden > 0 && ` ${hidden.toLocaleString('en-US')} spam or dust payment${hidden === 1 ? '' : 's'} hidden.`}
        </p>
        {last.cursor !== null && (
          <button type="button" className="button primary" disabled={busy} onClick={() => void next()}>
            {busy ? 'Reading…' : days.size === 0 ? 'Keep looking' : oldest ? 'Show newer' : 'Show older'}
          </button>
        )}
        {problem && (
          <p className="swap-warn" role="alert">
            {problem}
          </p>
        )}
      </div>
    </>
  );
}

function Download({ wallet, query }: { wallet: string; query: string }) {
  const [found, setFound] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const stop = useRef(false);
  // leaving the page or changing a filter ends the reading
  useEffect(() => {
    stop.current = false;
    setNote('');
    return () => {
      stop.current = true;
    };
  }, [wallet, query]);

  async function save() {
    stop.current = false;
    setNote('');
    setFound(0);
    const all = await readAll((cursor) => fetchPast(wallet, cursor === '' ? query : `${query}&cursor=${cursor}`), MOST_PAGES, (n) => {
      setFound(n);
      return !stop.current;
    });
    setFound(null);
    if (all.rows.length === 0) return setNote(all.error ? problemText(all.error) : 'There is nothing to save with those choices.');
    const url = URL.createObjectURL(new Blob([pastCsv(all.rows, all.names)], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `solana-history-${wallet.slice(0, 6)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    const count = `Saved ${all.rows.length.toLocaleString('en-US')} transaction${all.rows.length === 1 ? '' : 's'}`;
    setNote(all.complete ? `${count}. That is all of them.` : `${count}, but not all: it stopped at ${all.reached === null ? 'an unknown date' : niceDay(all.reached)}. ${all.error ? problemText(all.error) : 'Use the dates to save the rest as another file.'}`);
  }

  return (
    <div className="past-download">
      {found === null ? (
        <button type="button" className="button" onClick={() => void save()}>
          Download CSV
        </button>
      ) : (
        <button type="button" className="button" onClick={() => (stop.current = true)}>
          Stop and save
        </button>
      )}
      <p className="muted small" role="status">
        {found !== null ? `Reading… ${found.toLocaleString('en-US')} found so far` : note || 'Opens in Excel, Numbers or Google Sheets. Uses the choices above.'}
      </p>
      {found !== null && <span className="past-reading" aria-hidden="true" />}
    </div>
  );
}

export default function HistoryPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const names = useNicknames();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [other, setOther] = useState(params.get('with') ?? '');
  const [problem, setProblem] = useState('');
  usePageMeta(`History of ${shortId(id)} · Just Another Explorer`, 'Every transaction of a Solana wallet, with filters and a CSV download.');
  const value = (key: string) => params.get(key) ?? '';
  const query = new URLSearchParams(KEYS.flatMap((k) => (value(k) ? [[k, value(k)]] : []))).toString();
  const today = new Date().toISOString().slice(0, 10);

  const set = (changes: Record<string, string>) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        for (const [k, v] of Object.entries(changes)) v ? next.set(k, v) : next.delete(k);
        return next;
      },
      { replace: true },
    );

  async function apply(event: FormEvent) {
    event.preventDefault();
    setProblem('');
    if (other.trim() === '') return set({ token: token.trim(), with: '' });
    const found = await findId(other);
    if (found.type !== 'address') return setProblem(found.problem ?? 'The other wallet needs to be a full Solana address or a .sns name.');
    set({ token: token.trim(), with: found.id });
  }

  return (
    <PageTransition>
      <h1>Full history</h1>
      <p className="muted swap-intro">
        Every transaction of{' '}
        <Link to={`/address/${id}`} className="hl address">
          {names[id] ?? shortId(id)}
        </Link>
        , back to its first day.
      </p>
      <section className="neu-raised card past-filters" aria-label="Choose what to show">
        <div className="chart-range" role="group" aria-label="Kind of transaction">
          {SHOW.map(([key, label]) => (
            <button key={key} type="button" className={value('show') === key ? 'range-btn active' : 'range-btn'} aria-pressed={value('show') === key} onClick={() => set({ show: key })}>
              {label}
            </button>
          ))}
        </div>
        <form className="past-fields" onSubmit={(e) => void apply(e)}>
          <label>
            From
            <input type="date" value={value('from')} max={value('to') || today} onChange={(e) => set({ from: e.target.value })} />
          </label>
          <label>
            Until
            <input type="date" value={value('to')} min={value('from')} max={today} onChange={(e) => set({ to: e.target.value })} />
          </label>
          <label>
            Token
            <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="USDC, or an address" autoComplete="off" spellCheck={false} />
          </label>
          <label>
            Other wallet
            <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Address or .sns name" autoComplete="off" spellCheck={false} />
          </label>
          <button type="submit" className="button primary">
            Apply
          </button>
        </form>
        {problem && (
          <p className="swap-warn" role="alert">
            {problem}
          </p>
        )}
        <div className="past-switches">
          <label>
            <input type="checkbox" checked={value('order') === 'asc'} onChange={(e) => set({ order: e.target.checked ? 'asc' : '' })} /> Oldest first
          </label>
          <label>
            <input type="checkbox" checked={value('spam') === '1'} onChange={(e) => set({ spam: e.target.checked ? '1' : '' })} /> Show spam and dust
          </label>
          {query !== '' && (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setToken('');
                setOther('');
                setProblem('');
                setParams({}, { replace: true });
              }}
            >
              Clear all
            </button>
          )}
        </div>
        <Download wallet={id} query={query} />
      </section>
      <List key={id + query} wallet={id} query={query} oldest={value('order') === 'asc'} />
      <p className="muted small">Times are in UTC. Amounts come straight from the wallet’s balances before and after each transaction. Spam means unverified tokens and payments worth under a cent that arrived from someone else.</p>
    </PageTransition>
  );
}
