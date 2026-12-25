import { motion, useInView, useReducedMotion } from 'motion/react';
import { useRef, useState } from 'react';
import { formatUsd } from '../lib/format';
import { mixSlices } from '../lib/mix';

const COLORS = ['var(--accent)', '#8b5cf6', '#f59e0b', '#38bdf8', '#f472b6', 'var(--muted)'];

/** What the wallet's value is made of. Hover a slice or a row to read it in the middle. */
export default function WalletMix({ parts }: { parts: { name: string; usd: number }[] }) {
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.3 });
  const still = useReducedMotion();
  const [at, setAt] = useState<number | null>(null);
  const slices = mixSlices(parts);
  if (slices.length < 2) return null;
  const total = slices.reduce((sum, s) => sum + s.usd, 0);
  const picked = at === null ? null : slices[at];
  return (
    <section ref={ref} className="neu-raised card" aria-labelledby="mix-heading">
      <h2 id="mix-heading" className="label">
        What it holds
      </h2>
      <div className="mix" onPointerLeave={() => setAt(null)}>
        <div className="mix-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            {slices.map((s, i) => {
              const drawn = `${Math.max(0.6, s.pct - 0.9)} 100`;
              return (
                <motion.circle
                  key={s.name}
                  cx="60"
                  cy="60"
                  r="50"
                  pathLength={100}
                  stroke={COLORS[i]}
                  strokeDashoffset={-s.start}
                  className={at === null || at === i ? '' : 'dim'}
                  initial={{ strokeDasharray: still ? drawn : '0 100' }}
                  animate={seen || still ? { strokeDasharray: drawn } : undefined}
                  transition={{ duration: still ? 0 : 0.8, delay: still ? 0 : i * 0.09, ease: [0.16, 1, 0.3, 1] }}
                  onPointerEnter={() => setAt(i)}
                />
              );
            })}
          </svg>
          <div className="mix-middle" aria-hidden="true">
            <strong>{formatUsd(picked ? picked.usd : total)}</strong>
            <span className="muted small">{picked ? picked.name : 'priced total'}</span>
          </div>
        </div>
        <ul className="mix-list">
          {slices.map((s, i) => (
            <li key={s.name} className={at === i ? 'on' : ''} onPointerEnter={() => setAt(i)}>
              <i style={{ background: COLORS[i] }} aria-hidden="true" />
              <span>{s.name}</span>
              <span className="muted small mono">{formatUsd(s.usd)}</span>
              <strong className="mono">{s.pct.toFixed(1)}%</strong>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
