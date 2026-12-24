import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { StoryStep } from '../lib/api';
import { shortId } from '../lib/format';
import { useNicknames } from '../lib/nicknames';

interface Net {
  mint: string;
  symbol: string;
  amount: number;
}

/** Running total for the signer after each step, per token. */
export function netSoFar(steps: StoryStep[], through: number): Net[] {
  const net = new Map<string, Net>();
  for (let i = 0; i <= through && i < steps.length; i++) {
    const s = steps[i];
    const prev = net.get(s.mint)?.amount ?? 0;
    net.set(s.mint, { mint: s.mint, symbol: s.symbol, amount: prev + (s.direction === 'in' ? 1 : -1) * Number(s.amount) });
  }
  return [...net.values()].filter((n) => Math.abs(n.amount) > 1e-12);
}

const fmt = (n: number) => Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 6 });

/** A transaction walked one real transfer at a time, with the signer's running balance. */
export default function TxStory({ steps, names, fee }: { steps: StoryStep[]; names: Record<string, string>; fee: string }) {
  const [at, setAt] = useState(-1);
  const nicknames = useNicknames();
  if (steps.length === 0) return null;
  const named = (address: string) => nicknames[address] ?? names[address] ?? shortId(address);
  const done = at >= steps.length;

  const netChips = (through: number) => (
    <ul className="story-net" aria-label="Your net change so far">
      {netSoFar(steps, through).map((n) => (
        <li key={n.mint} className={n.amount > 0 ? 'up' : 'down'}>
          {n.amount > 0 ? '+' : '−'}
          {fmt(n.amount)} {n.symbol}
        </li>
      ))}
    </ul>
  );

  return (
    <section className="neu-raised card tx-story" aria-labelledby="story-step-heading">
      <h2 id="story-step-heading" className="label">
        Step through it
      </h2>
      {at < 0 ? (
        <>
          <p className="muted small">Watch the money move one real transfer at a time, and see the wallet’s balance change as it goes.</p>
          <button type="button" className="neu-raised neu-press button story-play" onClick={() => setAt(0)}>
            ▶ Play
          </button>
        </>
      ) : done ? (
        <>
          <p>
            <strong>That is the whole transaction.</strong> The wallet’s net change was:
          </p>
          {netChips(steps.length - 1)}
          <p className="muted small">Network fee paid: {fee} SOL.</p>
          <div className="story-controls">
            <button type="button" className="neu-raised neu-press button" onClick={() => setAt(-1)}>
              Replay
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted small story-progress" role="status">
            Step {at + 1} of {steps.length}
          </p>
          {(() => {
            const s = steps[at];
            const token = s.token.known && s.token.symbol ? s.token.symbol : s.symbol;
            return (
              <p className="story-line">
                <span className={`story-arrow ${s.direction}`} aria-hidden="true">
                  {s.direction === 'out' ? '↗' : '↙'}
                </span>
                <span>
                  The wallet {s.direction === 'out' ? 'sends' : 'receives'}{' '}
                  <strong>
                    {fmt(Number(s.amount))} {token}
                  </strong>{' '}
                  {s.direction === 'out' ? 'to' : 'from'}{' '}
                  <Link to={`/address/${s.counterparty}`} className="hl address">
                    {named(s.counterparty)}
                  </Link>
                  <span className="muted small"> via {s.program}</span>
                </span>
              </p>
            );
          })()}
          <div className="story-running">
            <span className="muted small">Net so far:</span>
            {netChips(at)}
          </div>
          <div className="story-controls">
            <button type="button" className="neu-raised neu-press button" disabled={at === 0} onClick={() => setAt(at - 1)}>
              Back
            </button>
            <button type="button" className="neu-raised neu-press button primary" onClick={() => setAt(at + 1)}>
              {at === steps.length - 1 ? 'Done' : 'Next step →'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
