import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import CountUp from '../components/CountUp';
import ErrorPanel from '../components/ErrorPanel';
import MoneyFlow from '../components/MoneyFlow';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import { fetchAddress, fetchCompare, fetchPositions, type AddressResponse } from '../lib/api';
import { compareRows } from '../lib/compare';
import { findId } from '../lib/names';
import { formatUsd, shortId, timeAgo } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

const SHOWN = 14;

function Pick({ a, b }: { a: string; b: string }) {
  const navigate = useNavigate();
  const [first, setFirst] = useState(a);
  const [second, setSecond] = useState(b);
  const [problem, setProblem] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    const ids = await Promise.all([first, second].map(findId));
    if (ids.some((id) => id.type !== 'address')) return setProblem(ids.find((id) => id.problem)?.problem ?? 'Both need to be full Solana wallet addresses or .sns names.');
    if (ids[0].id === ids[1].id) return setProblem('Those are the same wallet.');
    setProblem('');
    navigate(`/compare/${ids[0].id}/${ids[1].id}`);
  }
  return (
    <form className="neu-raised card compare-form" onSubmit={(e) => void submit(e)}>
      <label>
        <span className="label">First wallet</span>
        <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder="Paste an address" autoComplete="off" spellCheck={false} />
      </label>
      <label>
        <span className="label">Second wallet</span>
        <input value={second} onChange={(e) => setSecond(e.target.value)} placeholder="Paste an address" autoComplete="off" spellCheck={false} autoFocus={a !== '' && b === ''} />
      </label>
      <button type="submit" className="button primary">
        Compare
      </button>
      {problem && (
        <p className="small swap-warn" role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}

function Payments({ a, b, names }: { a: string; b: string; names: Record<string, string> }) {
  const { data, error, reload } = useFetch(() => fetchCompare(a, b), [a, b]);
  if (error) return <ErrorPanel error={error} onRetry={reload} />;
  if (!data) return <Skeleton lines={4} />;
  const looked = `Checked the newest ${data.sampled[0]} transactions of the first wallet and ${data.sampled[1]} of the second.`;
  if (data.count === 0) {
    return (
      <section className="neu-raised card">
        <h2 className="label">Did they ever pay each other?</h2>
        <p>
          <strong>Not that we can see.</strong> <span className="muted small">{looked} Older payments would not show here.</span>
        </p>
      </section>
    );
  }
  return (
    <>
      <MoneyFlow flows={data.moves} names={names} signers={[]} viewed={a} caption="first wallet" />
      <section className="neu-raised card">
        <h2 className="label">Payments between them</h2>
        <p>
          <strong>
            They have paid each other in {data.count} transaction{data.count === 1 ? '' : 's'}.
          </strong>{' '}
          <span className="muted small">{looked}</span>
        </p>
        <ul className="rows">
          {data.moves.map((m, i) => (
            <li key={m.signature + i}>
              <Link to={`/tx/${m.signature}`} state={{ wallet: a }} className="row tx-row">
                <strong>
                  {names[m.from] ?? shortId(m.from)} → {names[m.to] ?? shortId(m.to)}
                </strong>
                <span className="muted small">{timeAgo(m.time)}</span>
                <span className="amount">
                  {Number(m.amount).toLocaleString('en-US', { maximumFractionDigits: 6 })} {m.token.symbol || (m.mint.startsWith('So111') ? 'SOL' : 'tokens')}
                  {m.usd !== null && <span className="usd"> ≈ {formatUsd(m.usd)}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Compared({ a, b }: { a: string; b: string }) {
  const nicknames = useNicknames();
  const { data, error, reload } = useFetch(async () => {
    const perps = (id: string) => fetchPositions(id).then((p) => p.perps_value_usd ?? 0, () => 0);
    const [first, second, p, q] = await Promise.all([fetchAddress(a), fetchAddress(b), perps(a), perps(b)]);
    return { wallets: [first, second] as [AddressResponse, AddressResponse], perps: [p, q] as [number, number] };
  }, [a, b]);
  if (error) return <ErrorPanel error={error} onRetry={reload} />;
  if (!data) return <Skeleton lines={6} />;
  const names = { [a]: nicknames[a] ?? (data.wallets[0].name || shortId(a)), [b]: nicknames[b] ?? (data.wallets[1].name || shortId(b)) };
  const rows = compareRows(data.wallets[0], data.wallets[1], data.perps);
  const max = Math.max(0.01, ...rows.map((r) => Math.max(r.a, r.b)));
  const shared = rows.filter((r) => r.a > 0 && r.b > 0 && r.mint !== '');
  const totals = data.wallets.map((w, i) => (w.total_usd ?? 0) + data.perps[i]);
  const share = totals[0] + totals[1] > 0 ? (totals[0] / (totals[0] + totals[1])) * 100 : 50;
  return (
    <>
      <section className="neu-raised card versus" aria-label="Totals">
        {[a, b].map((id, i) => (
          <Link key={id} to={`/address/${id}`} className={i === 0 ? 'versus-side first' : 'versus-side second'}>
            <span className="mono">{names[id]}</span>
            <strong>
              <CountUp value={formatUsd(totals[i])} />
            </strong>
          </Link>
        ))}
        <span className="versus-bar" aria-hidden="true">
          <motion.i initial={{ width: '50%' }} animate={{ width: `${share}%` }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
        </span>
        <p className="muted small">
          {shared.length === 0 ? 'They hold no verified tokens in common.' : `Both hold ${shared.map((r) => r.name).slice(0, 6).join(', ')}${shared.length > 6 ? ` and ${shared.length - 6} more` : ''}.`}
        </p>
      </section>
      <section className="neu-raised card" aria-labelledby="side-heading">
        <h2 id="side-heading" className="label">
          Holdings side by side
        </h2>
        <ul className="compare-rows">
          {rows.slice(0, SHOWN).map((r, i) => (
            <li key={r.mint || r.name} className={r.a > 0 && r.b > 0 ? 'both' : ''}>
              {(['a', 'b'] as const).map((side) => (
                <span key={side} className={`compare-bar ${side}`}>
                  <motion.i aria-hidden="true" initial={{ width: 0 }} animate={{ width: `${(r[side] / max) * 100}%` }} transition={{ duration: 0.7, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }} />
                  <span>{r[side] > 0 ? formatUsd(r[side]) : '—'}</span>
                </span>
              ))}
              {r.mint ? (
                <Link to={`/token/${r.mint}`} className="compare-name">
                  {r.name}
                </Link>
              ) : (
                <span className="compare-name">{r.name}</span>
              )}
            </li>
          ))}
        </ul>
        {rows.length > SHOWN && <p className="muted small">Showing the {SHOWN} biggest of {rows.length}.</p>}
        <p className="muted small">Verified tokens with a price, at today’s prices.</p>
      </section>
      <Payments a={a} b={b} names={names} />
    </>
  );
}

export default function ComparePage() {
  const { a = '', b = '' } = useParams();
  usePageMeta('Compare two wallets · Just Another Explorer', 'Two Solana wallets side by side: balances, tokens in common and money sent between them.');
  return (
    <PageTransition>
      <h1>Compare two wallets</h1>
      <p className="muted swap-intro">What each one holds, what they have in common, and whether they have ever paid each other.</p>
      <Pick key={a + b} a={a} b={b} />
      {a && b && <Compared a={a} b={b} />}
    </PageTransition>
  );
}
