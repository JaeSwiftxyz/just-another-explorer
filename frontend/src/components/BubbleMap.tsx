import { motion } from 'motion/react';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { fetchHolderLinks, type HolderLink, type HoldersResponse } from '../lib/api';
import { linkGroups, packBubbles } from '../lib/bubbles';
import { shortId } from '../lib/format';
import { useNicknames } from '../lib/nicknames';

const GROUPS = ['#f59e0b', '#ec4899', '#38bdf8', '#a78bfa', '#84cc16'];

/** The biggest holders as bubbles, with lines between the ones that have paid each other. */
export default function BubbleMap({ mint, holders }: { mint: string; holders: HoldersResponse['holders'] }) {
  const nicknames = useNicknames();
  const [found, setFound] = useState<{ links: HolderLink[]; checked: number; total: number } | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [over, setOver] = useState<string | null>(null);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 620;
  const [w, h] = narrow ? [420, 460] : [940, 440];
  const bubbles = useMemo(() => packBubbles(holders.map((x) => x.pct), w, h), [holders, w, h]);
  const at = new Map(holders.map((x, i) => [x.owner, bubbles[i]]));
  const links = found?.links ?? [];
  const groups = linkGroups(links);
  const near = new Set(links.filter((l) => l.a === over || l.b === over).flatMap((l) => [l.a, l.b]));
  const label = (x: HoldersResponse['holders'][number]) => nicknames[x.owner] ?? (x.label || shortId(x.owner, 4));
  const reading = holders.find((x) => x.owner === over);

  async function find() {
    setState('busy');
    try {
      setFound(await fetchHolderLinks(mint));
      setState('idle');
    } catch {
      setState('failed');
    }
  }

  return (
    <section className="neu-raised card bubble-map" aria-labelledby="bubbles-heading">
      <h2 id="bubbles-heading" className="label">
        Holder map
      </h2>
      <p className="muted small bubble-read" aria-live="polite">
        {reading ? (
          <>
            <strong>{label(reading)}</strong> holds {reading.pct}%{reading.pool && ', a trading pool'}
            {near.size > 1 && `, linked to ${near.size - 1} other holder${near.size === 2 ? '' : 's'}`}
          </>
        ) : (
          `The ${holders.length} biggest holders. Bigger bubble, bigger share. Tap one to open that wallet.`
        )}
      </p>
      <svg viewBox={`0 0 ${w} ${h}`} className={over ? 'bubbles reading' : 'bubbles'} role="group" aria-label="Biggest holders of this token" onPointerLeave={() => setOver(null)}>
        {links.map((l, i) => {
          const [a, b] = [at.get(l.a), at.get(l.b)];
          return (
            a &&
            b && (
              <motion.line
                key={l.a + l.b}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={GROUPS[(groups.get(l.a) ?? 0) % GROUPS.length]}
                strokeWidth={Math.min(9, 2.5 + l.count / 4)}
                strokeLinecap="round"
                className={near.has(l.a) && near.has(l.b) ? 'on' : ''}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.8, delay: i * 0.15 }}
              />
            )
          );
        })}
        {holders.map((x, i) => {
          const { r, x: cx, y: cy } = bubbles[i];
          const group = groups.get(x.owner);
          // monospace letters are about 0.6 as wide as they are tall, so this fills the bubble and no more
          const size = Math.min(17, (r * 1.75) / (0.6 * label(x).length));
          return (
            <Link
              key={x.owner}
              to={`/address/${x.owner}`}
              aria-label={`${label(x)}, ${x.pct}%${x.pool ? ', trading pool' : ''}`}
              className={[x.pool && 'pool', (x.owner === over || near.has(x.owner)) && 'on'].filter(Boolean).join(' ')}
              onPointerEnter={() => setOver(x.owner)}
              onFocus={() => setOver(x.owner)}
              onBlur={() => setOver(null)}
              style={{ '--bubble': group === undefined ? 'var(--accent)' : GROUPS[group % GROUPS.length], '--float': `${4.5 + (i % 5) * 0.7}s`, '--wait': `${i * -0.9}s` } as CSSProperties}
            >
              <motion.g initial={{ opacity: 0, scale: 0.2 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 170, damping: 17, delay: i * 0.035 }}>
                <circle cx={cx} cy={cy} r={r} />
                {size > 9 && (
                  <>
                    <text x={cx} y={cy - 1} fontSize={size}>
                      {label(x)}
                    </text>
                    <text x={cx} y={cy + size * 1.15} fontSize={size * 0.92} className="pct">
                      {x.pct}%
                    </text>
                  </>
                )}
              </motion.g>
            </Link>
          );
        })}
      </svg>
      {found ? (
        <p className="small">
          {links.length === 0
            ? 'None of these wallets have paid each other in their newest transactions.'
            : `${links.length} pair${links.length === 1 ? ' of these holders has' : 's of these holders have'} paid each other recently. That can mean one owner behind several wallets, or just two traders.`}{' '}
          <span className="muted">
            Checked the newest 100 transactions of {found.checked} of {found.total} wallets{found.checked < found.total && '; the rest did not answer'}.
          </span>
        </p>
      ) : (
        <p className="bubble-find">
          <button type="button" className="button" disabled={state === 'busy'} onClick={find}>
            {state === 'busy' ? 'Looking for links…' : 'Find links between them'}
          </button>
          <span className="muted small" role="status">
            {state === 'failed' ? 'That did not work. Try again in a minute.' : 'Reads each wallet’s recent payments. Takes about 20 seconds.'}
          </span>
        </p>
      )}
    </section>
  );
}
