import { motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { StakeAccount, StakeResponse } from '../lib/api';
import { formatUsd, niceDay, shortId } from '../lib/format';
import CountUp from './CountUp';
import Monogram from './Monogram';

const STATE: Record<StakeAccount['state'], string> = {
  active: 'Earning',
  starting: 'Starting, earns from the next epoch',
  stopping: 'Being unstaked, free next epoch',
  idle: 'Not staked, earning nothing',
};
const sol = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: n >= 1 ? 4 : 6 });

/** SOL this wallet staked itself, shown only when there is some. */
export default function StakePanel({ data }: { data: StakeResponse }) {
  const [at, setAt] = useState<number | null>(null);
  if (data.count === 0) return null;
  const top = Math.max(1e-9, ...data.rewards.map((r) => Number(r.sol)));
  const earned = data.rewards.reduce((n, r) => n + Number(r.sol), 0);
  const picked = at === null ? null : data.rewards[at];
  return (
    <section className="neu-raised card stake" aria-labelledby="stake-heading">
      <h2 id="stake-heading" className="label">
        Staked SOL
      </h2>
      <p className="tm-value">
        <strong>
          <CountUp value={`${sol(Number(data.sol))} SOL`} />
        </strong>{' '}
        {data.usd !== null && <span className="muted">≈ {formatUsd(data.usd)}</span>}
      </p>
      {earned > 0 && (
        <>
          <p className="chart-readout" aria-live="polite">
            {picked ? (
              <>
                <strong>+{sol(Number(picked.sol))} SOL</strong> <span className="muted">in epoch {picked.epoch}</span>
              </>
            ) : (
              <>
                <strong className="perp-up">+{sol(earned)} SOL</strong> <span className="muted">earned in the last {data.rewards.length} epochs</span>
              </>
            )}
          </p>
          <ol className="stake-bars" onPointerLeave={() => setAt(null)}>
            {data.rewards.map((r, i) => (
              <li key={r.epoch} tabIndex={0} className={at === i ? 'on' : ''} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} aria-label={`Epoch ${r.epoch}: ${r.sol} SOL`}>
                <motion.i initial={{ height: 0 }} whileInView={{ height: `${Math.max(2, (Number(r.sol) / top) * 100)}%` }} viewport={{ once: true }} transition={{ duration: 0.7, delay: i * 0.045, ease: [0.16, 1, 0.3, 1] }} />
              </li>
            ))}
          </ol>
        </>
      )}
      <ul className="stake-list">
        {data.accounts.map((a) => (
          <li key={a.account}>
            {a.logo ? <img src={a.logo} alt="" width={28} height={28} loading="lazy" className="token-logo" /> : <Monogram text={a.name || '?'} seed={a.vote || a.account} />}
            <span>
              {a.vote ? <Link to={`/validator/${a.vote}`}>{a.name || shortId(a.vote)}</Link> : <strong>No validator</strong>}
              <span className={a.state === 'active' && !a.down ? 'small perp-up' : 'small muted'}>
                {STATE[a.state]}
                {a.state === 'active' && a.commission !== null && ` · validator keeps ${a.commission}%`}
              </span>
              {a.down && a.state !== 'idle' && <span className="small stake-down">This validator has stopped voting, so this stake earns nothing until it is back or you move it.</span>}
              {a.locked_until !== null && <span className="small muted">Locked until {niceDay(a.locked_until)}</span>}
            </span>
            <span className="amount">{sol(Number(a.sol))} SOL</span>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {data.count > data.accounts.length && `Showing the ${data.accounts.length} biggest of ${data.count} stake accounts, and the earnings of those. `}
        Staking rewards only: extra tips some validators pass on are not counted. Tokens such as mSOL and JitoSOL are staked by someone else for you, so they are listed with your tokens. An epoch is Solana’s pay period, about a day at today’s speed.
      </p>
    </section>
  );
}
