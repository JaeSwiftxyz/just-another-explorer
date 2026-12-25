import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { StoryStep } from '../lib/api';
import { flowAmount } from '../lib/flow';
import { shortId } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import FullScreen from './FullScreen';
import { Coin } from './MoneyFlow';

const FLY_S = 1.5;
const STEP_MS = 2800;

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

/** Where the wallet stands, in percent of the stage: to the left of a single other address, or in the middle of several. */
const homeX = (count: number) => (count === 1 ? 27 : 50);

/** Where each other address stands. */
export function seats(count: number): { x: number; y: number }[] {
  if (count === 1) return [{ x: 73, y: 50 }];
  // two sit level with the wallet; more go round it, starting at the top
  const start = count > 2 ? -Math.PI / 2 : 0;
  return Array.from({ length: count }, (_, i) => {
    const angle = start + (i / count) * Math.PI * 2;
    return { x: 50 + Math.cos(angle) * 34, y: 50 + Math.sin(angle) * 36 };
  });
}

interface Props {
  steps: StoryStep[];
  names: Record<string, string>;
  fee: string;
}

function Replay({ steps, names, fee, onClose }: Props & { onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [landed, setLanded] = useState(false);
  const [playing, setPlaying] = useState(true);
  const still = useReducedMotion();
  const nicknames = useNicknames();
  const named = (address: string) => nicknames[address] ?? names[address] ?? shortId(address);
  const others = [...new Set(steps.map((s) => s.counterparty))];
  const places = seats(others.length);
  const home = homeX(others.length);
  const done = at >= steps.length;
  const step = done ? undefined : steps[at];
  const hub = { left: `${home}%`, top: '50%' };
  const there = places[Math.max(0, others.indexOf(step?.counterparty ?? ''))];
  const seat = { left: `${there.x}%`, top: `${there.y}%` };
  const go = (to: number) => {
    setLanded(false);
    setAt(Math.max(0, Math.min(steps.length, to)));
  };

  // the balance changes when the coin arrives, not when it leaves
  useEffect(() => {
    if (done) return;
    const land = window.setTimeout(() => setLanded(true), still ? 0 : FLY_S * 1000);
    const next = playing ? window.setTimeout(() => go(at + 1), STEP_MS) : 0;
    return () => {
      clearTimeout(land);
      clearTimeout(next);
    };
  }, [at, playing, done, still]);

  const net = netSoFar(steps, landed ? at : at - 1);
  const symbol = (s: StoryStep) => (s.token.known && s.token.symbol) || s.symbol;
  return (
    <FullScreen
      label="Transaction replay"
      onClose={onClose}
      onStep={(by) => {
        setPlaying(false);
        go(at + by);
      }}
    >
      <p className="replay-line" role="status">
        {step ? (
          <>
            The wallet {step.direction === 'out' ? 'sends' : 'receives'}{' '}
            <strong>
              {flowAmount(Number(step.amount))} {symbol(step)}
            </strong>{' '}
            {step.direction === 'out' ? 'to' : 'from'} {named(step.counterparty)}
            <span className="muted small"> via {step.program}</span>
          </>
        ) : (
          <>
            <strong>That is the whole transaction.</strong> <span className="muted small">Network fee: {fee} SOL</span>
          </>
        )}
      </p>
      <div className="replay-stage" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {places.map((p, i) => (
            <line key={i} x1={home} y1={50} x2={p.x} y2={p.y} vectorEffect="non-scaling-stroke" className={step?.counterparty === others[i] ? 'now' : steps.slice(0, at).some((s) => s.counterparty === others[i]) ? 'past' : ''} />
          ))}
        </svg>
        {others.map((address, i) => (
          <div key={address} className={step?.counterparty === address ? 'neu-raised replay-node now' : 'neu-raised replay-node'} style={{ left: `${places[i].x}%`, top: `${places[i].y}%` }}>
            <span className="mono">{named(address)}</span>
          </div>
        ))}
        <motion.div
          className="neu-raised replay-node me"
          style={{ left: `${home}%` }}
          key={landed ? `${at}-landed` : at}
          initial={{ x: '-50%', y: '-50%', scale: landed && !still ? 1.09 : 1 }}
          animate={{ x: '-50%', y: '-50%', scale: 1 }}
        >
          <img src="/explorer/assets/logos/wallet.svg" alt="" width={34} height={34} />
          <strong>The wallet</strong>
        </motion.div>
        {step && !still && (
          <motion.span
            key={at}
            className={`replay-coin ${step.direction}`}
            initial={{ ...(step.direction === 'out' ? hub : seat), opacity: 0 }}
            animate={{ ...(step.direction === 'out' ? seat : hub), opacity: [0, 1, 1, 0] }}
            transition={{ duration: FLY_S, ease: 'easeInOut' }}
          >
            <Coin mint={step.mint} token={step.token} size={52} />
          </motion.span>
        )}
      </div>
      <ul className="story-net" aria-label="The wallet’s balance change so far">
        {net.length === 0 && <li>No change yet</li>}
        {net.map((n) => (
          <motion.li key={n.mint} layout initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={n.amount > 0 ? 'up' : 'down'}>
            {n.amount > 0 ? '+' : '−'}
            {flowAmount(Math.abs(n.amount))} {n.symbol}
          </motion.li>
        ))}
      </ul>
      <div className="replay-controls">
        <button type="button" className="button" disabled={at === 0} onClick={() => { setPlaying(false); go(at - 1); }}>
          Back
        </button>
        {done ? (
          <button type="button" className="button primary" onClick={() => { setPlaying(true); go(0); }}>
            Play again
          </button>
        ) : (
          <button type="button" className="button primary" onClick={() => setPlaying(!playing)}>
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
        <button type="button" className="button" disabled={done} onClick={() => { setPlaying(false); go(at + 1); }}>
          Next
        </button>
      </div>
      <ol className="replay-dots">
        {steps.map((_, i) => (
          <li key={i}>
            <button type="button" className={i === at ? 'now' : i < at ? 'past' : ''} aria-label={`Step ${i + 1} of ${steps.length}`} aria-current={i === at ? 'step' : undefined} onClick={() => { setPlaying(false); go(i); }} />
          </li>
        ))}
      </ol>
    </FullScreen>
  );
}

/** Opens the transaction as a short film: every real transfer in order, with the wallet's balance changing as coins land. */
export default function TxStory({ steps, names, fee }: Props) {
  const [open, setOpen] = useState(false);
  if (steps.length === 0) return null;
  return (
    <section className="neu-raised card tx-story" aria-labelledby="story-step-heading">
      <button type="button" className="replay-open" onClick={() => setOpen(true)}>
        <span className="replay-play" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M8 5.5v13l11-6.5z" />
          </svg>
        </span>
        <span>
          <strong id="story-step-heading">Replay this transaction</strong>
          <span className="muted small">
            {steps.length === 1 ? 'One transfer' : `${steps.length} transfers`}, full screen, with the wallet’s balance changing as the coins land.
          </span>
        </span>
      </button>
      {open && <Replay steps={steps} names={names} fee={fee} onClose={() => setOpen(false)} />}
    </section>
  );
}
