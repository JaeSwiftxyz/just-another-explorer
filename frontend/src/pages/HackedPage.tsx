import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import { Coin, symbolOf } from '../components/MoneyFlow';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import { ApiRequestError, apiErrorMessage, fetchSent, fetchTrace, type Sent, type TraceResponse } from '../lib/api';
import { findId } from '../lib/names';
import { flowAmount } from '../lib/flow';
import { formatUsd, niceDay, shortId, utcTime } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import { endText, reportText } from '../lib/report';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

const MOST = 5;
const FIRST = [
  ['Stop using this wallet', 'If someone has your recovery phrase, changing a password does not lock them out. Nothing does.'],
  ['Move what is left to a brand-new wallet', 'Make it with a new recovery phrase, on a device you trust. Move the most valuable things first. Adding another account under the old phrase is not enough.'],
  ['If SOL vanishes the moment it arrives, stop sending it', 'A bot is watching the wallet and will take that too.'],
  ['If you only approved something bad, remove the permission', 'That helps when you never typed your phrase anywhere. When in doubt, move to a new wallet as well.'],
  ['Ignore anyone who offers to get it back', 'People will message you promising recovery for a fee, sometimes posing as lawyers or police. The FBI warns this is a second scam.'],
] as const;

const REPORT_TO = [
  ['The exchange the money reached', 'Look for “law enforcement” or “report stolen funds” in its help centre. Be quick: it can only freeze what has not been withdrawn.', null],
  ['United Kingdom: Report Fraud', 'Online any time, or 0300 123 2040. It replaced Action Fraud. In Scotland, call Police Scotland on 101.', 'https://www.reportfraud.police.uk/'],
  ['United States: FBI IC3', 'It asks for addresses, amounts, times and transaction IDs, which are all in your report.', 'https://www.ic3.gov/'],
  ['Anywhere else', 'Report it to your local police and ask for a reference number. Exchanges usually want one before they act.', null],
] as const;

function Trail({ trace, names }: { trace: TraceResponse; names: Record<string, string> }) {
  const name = (address: string) => names[address] ?? shortId(address);
  return (
    <div className="trail">
      <ol>
        {trace.hops.map((h, i) => (
          <motion.li key={h.signature + h.to + i} style={{ '--depth': h.depth - 1 } as React.CSSProperties} initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.18 }}>
            <motion.span className="trail-coin" aria-hidden="true" initial={{ y: -26, rotate: -180 }} animate={{ y: 0, rotate: 0 }} transition={{ delay: i * 0.18, type: 'spring', stiffness: 150, damping: 13 }}>
              <Coin mint={h.mint} token={h.token} size={26} />
            </motion.span>
            <span>
              {h.swap ? (
                <>
                  <Link to={`/address/${h.from}`} className="hl address">
                    {name(h.from)}
                  </Link>{' '}
                  swapped {flowAmount(Number(h.amount))} {symbolOf(h.mint, h.token)} for {flowAmount(Number(h.swap.amount))} {symbolOf(h.swap.mint, h.swap.token)}
                </>
              ) : (
                <>
                  {flowAmount(Number(h.amount))} {symbolOf(h.mint, h.token)} went to{' '}
                  <Link to={`/address/${h.to}`} className="hl address">
                    {name(h.to)}
                  </Link>
                </>
              )}
              <Link to={`/tx/${h.signature}`} className="muted small trail-when">
                {utcTime(h.time)}
              </Link>
            </span>
          </motion.li>
        ))}
      </ol>
      <ul className="trail-ends">
        {trace.ends.map((e, i) => (
          <motion.li key={e.address + i} className={`neu-inset ${e.reason}`} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: trace.hops.length * 0.18 + i * 0.1 }}>
            <strong>
              {flowAmount(Number(e.amount))} {symbolOf(e.mint, e.token)}
            </strong>
            <Link to={`/address/${e.address}`} className="hl address mono">
              {name(e.address)}
            </Link>
            <span>{endText(e, name(e.address))}.</span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

function Case({ wallet }: { wallet: string }) {
  const { data, error, reload } = useFetch(() => fetchSent(wallet), [wallet]);
  const nicknames = useNicknames();
  const [picked, setPicked] = useState<string[]>([]);
  const [traces, setTraces] = useState<TraceResponse[]>([]);
  const [busy, setBusy] = useState(0);
  const [problem, setProblem] = useState('');
  const [copied, setCopied] = useState(false);
  if (error) return <ErrorPanel error={error} onRetry={reload} />;
  if (!data) return <Skeleton lines={5} />;
  const names: Record<string, string> = { ...data.names, ...Object.assign({}, ...traces.map((t) => t.names)), ...nicknames };
  const thefts = data.sends.filter((s) => picked.includes(s.signature));
  const text = traces.length > 0 ? reportText(wallet, thefts, traces, Date.now() / 1000) : '';

  function toggle(signature: string) {
    setTraces([]);
    setPicked((p) => (p.includes(signature) ? p.filter((s) => s !== signature) : p.length < MOST ? [...p, signature] : p));
  }

  async function follow(list: Sent[]) {
    setProblem('');
    setTraces([]);
    const found: TraceResponse[] = [];
    for (const [i, theft] of list.entries()) {
      setBusy(i + 1);
      try {
        found.push(await fetchTrace(wallet, theft.signature));
        setTraces([...found]);
      } catch (e) {
        setProblem(`Could not follow theft ${i + 1}: ${e instanceof ApiRequestError ? apiErrorMessage(e.code, e.status) : 'something went wrong.'}`);
      }
    }
    setBusy(0);
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `solana-theft-report-${shortId(wallet, 6).replace('…', '-')}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <section className="neu-raised card no-print" aria-labelledby="pick-heading">
        <h2 id="pick-heading">2. Which of these were not you?</h2>
        {data.sends.length === 0 ? (
          <p>We found no recent payments out of this wallet. Check the address is the one that was robbed.</p>
        ) : (
          <>
            <p>Tick up to {MOST}. These are its latest payments out, newest first, without swaps.</p>
            <ul className="clean-list">
              {data.sends.map((s) => (
                <li key={s.signature}>
                  <label className="clean-item">
                    <input type="checkbox" checked={picked.includes(s.signature)} disabled={busy > 0 || (!picked.includes(s.signature) && picked.length >= MOST)} onChange={() => toggle(s.signature)} />
                    <span>
                      <strong>{s.text}</strong> <span className="muted small">to {names[s.to] ?? shortId(s.to)}</span>
                    </span>
                    <span className="amount">
                      {s.usd !== null && formatUsd(s.usd)} <span className="muted small">{niceDay(s.time)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {data.more && <p className="muted small">This wallet has older payments that are not shown.</p>}
            <button type="button" className="button primary" disabled={picked.length === 0 || busy > 0} onClick={() => void follow(thefts)}>
              {busy > 0 ? `Following theft ${busy} of ${picked.length}…` : 'Follow the money'}
            </button>
          </>
        )}
        {problem && (
          <p className="swap-warn" role="alert">
            {problem}
          </p>
        )}
      </section>
      {traces.length > 0 && (
        <>
          <section className="neu-raised card no-print" aria-labelledby="trail-heading">
            <h2 id="trail-heading">3. Where it went</h2>
            {traces.map((t) => (
              <Trail key={t.signature} trace={t} names={names} />
            ))}
            <p className="muted small">A best guess: we follow money in the order it left each wallet. It shows wallets, not people, and it is not proof on its own.</p>
          </section>
          {busy === 0 && (
            <>
              <section className="neu-raised card report-card" aria-labelledby="report-heading">
                <h2 id="report-heading" className="no-print">
                  4. Your report
                </h2>
                <div className="receipt-tools no-print">
                  <button type="button" className="button primary" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}>
                    {copied ? 'Copied' : 'Copy the report'}
                  </button>
                  <button type="button" className="button" onClick={download}>
                    Download
                  </button>
                  <button type="button" className="button" onClick={() => window.print()}>
                    Print or save as PDF
                  </button>
                </div>
                <pre className="report" tabIndex={0}>
                  {text}
                </pre>
              </section>
              <section className="neu-raised card no-print" aria-labelledby="send-heading">
                <h2 id="send-heading">5. Send it, today if you can</h2>
                <ul className="hacked-steps plain">
                  {REPORT_TO.map(([title, body, url]) => (
                    <li key={title}>
                      <strong>
                        {url ? (
                          <a href={url} target="_blank" rel="noopener noreferrer">
                            {title}
                          </a>
                        ) : (
                          title
                        )}
                      </strong>
                      <span>{body}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </>
      )}
    </>
  );
}

export default function HackedPage() {
  usePageMeta('I’ve been hacked · Just Another Explorer', 'What to do first, where the money went, and a report for exchanges and the police.');
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [text, setText] = useState(id);
  const [problem, setProblem] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = await findId(text);
    if (found.type !== 'address') return setProblem(found.problem ?? 'Paste the full address of the wallet that was robbed. Never your recovery phrase.');
    setProblem('');
    navigate(`/hacked/${found.id}`);
  }
  return (
    <PageTransition>
      <div className="no-print">
        <h1>I’ve been hacked</h1>
        <p className="muted swap-intro">Take a breath. First protect what is left, then we follow what was taken and write the report for you.</p>
        <section className="neu-raised card" aria-labelledby="first-heading">
          <h2 id="first-heading">1. Do this now</h2>
          <ol className="hacked-steps">
            {FIRST.map(([title, body], i) => (
              <li key={title}>
                <strong>{title}</strong>
                <span>
                  {body}
                  {i === 3 && (
                    <>
                      {' '}
                      <Link to={id ? `/clean/${id}` : '/clean'}>Remove permissions</Link>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>
        <form className="neu-raised card tool-form" onSubmit={(e) => void submit(e)}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Address of the wallet that was robbed" aria-label="Address of the wallet that was robbed" autoComplete="off" spellCheck={false} />
          <button type="submit" className="button primary" disabled={text.trim() === ''}>
            Show its payments
          </button>
          <p className="muted small">You do not need to connect it. We never ask for a recovery phrase or a fee.</p>
          {problem && (
            <p className="swap-warn" role="alert">
              {problem}
            </p>
          )}
        </form>
      </div>
      {id && <Case key={id} wallet={id} />}
    </PageTransition>
  );
}
