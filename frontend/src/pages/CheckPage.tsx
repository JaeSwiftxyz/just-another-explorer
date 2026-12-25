import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import MoneyFlow, { symbolOf } from '../components/MoneyFlow';
import PageTransition from '../components/PageTransition';
import { ApiRequestError, apiErrorMessage, precheck, type PrecheckResponse } from '../lib/api';
import { formatUsd, shortId } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import { item, stagger } from '../lib/stagger';
import { usePageMeta } from '../lib/usePageMeta';

// made-up and unsigned: they borrow a well-known exchange wallet so the preview has a real balance to work with
const EXAMPLES = [
  ['An ordinary payment', 'AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAEDfowIh2C/3h3dzzLBfyCbgkLuUqrxMfrNiNDqLG0LBvJIwBtQWQBUVdncsMa87Ny0+1suq8GpqCtXOSuqpA8E5gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcBAgIAAQwCAAAAAC9oWQAAAAA='],
  ['A wallet-stealing trick', 'AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAECfowIh2C/3h3dzzLBfyCbgkLuUqrxMfrNiNDqLG0LBvIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHAQEBACQBAAAAIkt04QiqvUD0A6qS3jvDIzFUkCZZSJDSdtVXlYbjwYU='],
] as const;

const MARK = { bad: '!', warn: '!', info: 'i' } as const;

export function CheckResult({ result }: { result: PrecheckResponse }) {
  const names = { ...result.names, ...useNicknames() };
  const named = (address: string) => names[address] ?? shortId(address);
  return (
    <motion.div {...stagger}>
      <motion.section variants={item} className={`neu-raised card verdict ${result.verdict}`} role="status">
        <h2>{result.title}</h2>
        <p className="verdict-text">{result.text}</p>
        {result.changes.length > 0 && (
          <ul className="rows">
            {result.changes.map((c) => (
              <li key={c.wallet + c.mint} className="row">
                <strong className={c.sent ? 'perp-down' : 'perp-up'}>
                  {c.sent ? '−' : '+'}
                  {Number(c.amount).toLocaleString('en-US', { maximumFractionDigits: 9 })} {symbolOf(c.mint, c.token)}
                </strong>
                {c.usd !== null && <span className="muted small">≈ {formatUsd(c.usd)}</span>}
                <span className="amount">
                  <Link to={`/address/${c.wallet}`} className="hl address mono">
                    {named(c.wallet)}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </motion.section>
      {result.flags.length > 0 && (
        <motion.section variants={item} className="neu-raised card" aria-labelledby="flags-heading">
          <h2 id="flags-heading" className="label">
            What to look at
          </h2>
          <ul className="flag-list">
            {result.flags.map((f) => (
              <li key={f.title + f.address} className={f.level}>
                <span className={`check-mark ${f.level}`} aria-hidden="true">
                  {MARK[f.level]}
                </span>
                <span>
                  <strong>{f.title}</strong>
                  <span className="muted">{f.detail}</span>
                  {f.address && (
                    <Link to={`/address/${f.address}`} className="hl address mono alert-address">
                      {f.address}
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </motion.section>
      )}
      <MoneyFlow flows={result.flows} names={names} signers={result.wallets} prices={result.prices} />
      <motion.section variants={item} className="neu-raised card">
        <h2 className="label">What this preview can’t tell you</h2>
        <p>
          We ran it on a Solana node a moment ago without sending it. A dishonest app can make a transaction behave well in a preview and differently once signed, and prices and balances can move. If you did not expect this transaction, do not sign it,
          whatever it says above.
        </p>
        <p className="muted small">
          Signed by {result.wallets.map(named).join(', ')}
          {result.fee_sol !== null && ` · network fee about ${result.fee_sol} SOL`} · runs {result.programs.map((p) => p.name).join(', ')}
        </p>
      </motion.section>
    </motion.div>
  );
}

export default function CheckPage() {
  usePageMeta('Check before you sign · Just Another Explorer', 'Paste an unsigned Solana transaction and see in plain English what it would do.');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PrecheckResponse | null>(null);
  const [problem, setProblem] = useState('');

  async function run(tx: string) {
    setBusy(true);
    setProblem('');
    setResult(null);
    try {
      setResult(await precheck(tx));
    } catch (e) {
      setProblem(e instanceof ApiRequestError ? apiErrorMessage(e.code, e.status) : 'Something went wrong. Try again.');
    }
    setBusy(false);
  }

  return (
    <PageTransition>
      <h1>Check before you sign</h1>
      <p className="muted swap-intro">Paste a transaction someone wants you to sign. We run it without sending it and tell you in plain English what it would do.</p>
      <form
        className="neu-raised card check-form"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run(text);
        }}
      >
        <label htmlFor="check-tx" className="label">
          Unsigned transaction
        </label>
        <textarea id="check-tx" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="A long block of letters and numbers, in base64 or base58" spellCheck={false} autoComplete="off" />
        <div className="check-actions">
          <button type="submit" className="button primary" disabled={busy || text.trim() === ''}>
            {busy ? 'Checking…' : 'Check it'}
          </button>
          <span className="muted small">Or try:</span>
          {EXAMPLES.map(([name, tx]) => (
            <button
              key={name}
              type="button"
              className="button"
              disabled={busy}
              onClick={() => {
                setText(tx);
                void run(tx);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <p className="muted small">Never paste a secret key or recovery phrase, here or anywhere. A transaction to check is not one of those. We do not store what you paste.</p>
      </form>
      {problem && (
        <p className="swap-warn" role="alert">
          {problem}
        </p>
      )}
      {result && <CheckResult result={result} />}
    </PageTransition>
  );
}
