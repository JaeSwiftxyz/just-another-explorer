import { motion, useInView } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchLife, type LifeResponse } from '../lib/api';
import { chartPath, chartPoints } from '../lib/chart';
import { formatPrice, niceDay, shortId } from '../lib/format';
import { stillMotion } from '../lib/motion';
import { useNicknames } from '../lib/nicknames';
import { useFetch } from '../lib/useFetch';
import Skeleton from './Skeleton';

const W = 600;
const H = 220;
const PAD = 14;
const PLAY_S = 14;

function Life({ data }: { data: LifeResponse }) {
  const nicknames = useNicknames();
  const { points, chapters, buyers } = data;
  const last = points.length - 1;
  const [at, setAt] = useState(() => (stillMotion() ? last : 0));
  const [playing, setPlaying] = useState(() => !stillMotion());
  const clip = useId();
  const drawn = points.length >= 3;

  useEffect(() => {
    if (!playing || !drawn) return;
    let frame = 0;
    let before = performance.now();
    frame = requestAnimationFrame(function tick(now) {
      const step = ((now - before) / 1000 / PLAY_S) * last;
      before = now;
      setAt((v) => {
        if (v + step >= last) setPlaying(false);
        return Math.min(last, v + step);
      });
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, drawn, last]);

  const values = points.map((p) => p.c);
  const spots = drawn ? chartPoints(values, W, H, PAD) : [];
  const index = Math.floor(at);
  const x = drawn ? PAD + (at / last) * (W - PAD * 2) : 0;
  const now = drawn ? points[index].t : Infinity;
  const reached = chapters.filter((c) => c.t <= now || at >= last);
  const current = reached[reached.length - 1];
  const spotOf = (t: number) => spots[points.findIndex((p) => p.t >= t)];

  return (
    <>
      {drawn && (
        <>
          <p className="chart-readout">
            <strong>{formatPrice(points[index].c)}</strong> <span className="muted small">{niceDay(points[index].t)}</span>
          </p>
          <div className="life-chart" role="img" aria-label={`Price from ${niceDay(points[0].t)} to ${niceDay(points[last].t)}. The chapters below tell the same story in words.`}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
              <clipPath id={clip}>
                <rect x="0" y="0" width={x} height={H} />
              </clipPath>
              <path d={chartPath(values, W, H, PAD)} className="life-ghost" vectorEffect="non-scaling-stroke" />
              <g clipPath={`url(#${clip})`}>
                <path d={`${chartPath(values, W, H, PAD)} L ${W - PAD} ${H} L ${PAD} ${H} Z`} className="life-fill" />
                <path d={chartPath(values, W, H, PAD)} className="life-line" vectorEffect="non-scaling-stroke" />
              </g>
            </svg>
            {reached.map((c) => {
              const spot = c.t >= points[0].t ? spotOf(c.t) : undefined;
              return spot && <span key={c.kind} className={`life-mark ${c.kind}`} style={{ left: `${(spot[0] / W) * 100}%`, top: `${(spot[1] / H) * 100}%` }} aria-hidden="true" />;
            })}
            <span className="life-head" style={{ left: `${(x / W) * 100}%`, top: `${(spots[index][1] / H) * 100}%` }} aria-hidden="true" />
          </div>
          <div className="life-controls">
            <button
              type="button"
              className="button primary"
              onClick={() => {
                if (at >= last) setAt(0);
                setPlaying(!playing);
              }}
            >
              {playing ? 'Pause' : at >= last ? 'Play again' : 'Play'}
            </button>
            <input
              type="range"
              min={0}
              max={last}
              value={index}
              aria-label="Move through the token’s life"
              aria-valuetext={niceDay(points[index].t)}
              onChange={(e) => {
                setPlaying(false);
                setAt(Number(e.target.value));
              }}
            />
          </div>
        </>
      )}
      <ol className="life-chapters">
        {chapters.map((c) => (
          <li key={c.kind} className={`${c.kind}${reached.includes(c) ? ' reached' : ''}${c === current ? ' current' : ''}`}>
            <span className="muted small">{niceDay(c.t)}</span>
            <strong>{c.title}</strong>
            <span>{c.text}</span>
          </li>
        ))}
      </ol>
      {buyers.length > 0 && (
        <details>
          <summary>The first buyers we can see</summary>
          <ul className="rows life-buyers">
            {buyers.map((b, i) => (
              <motion.li key={b.owner} className="row" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} transition={{ delay: i * 0.05 }}>
                <Link to={`/address/${b.owner}`} className="hl address mono">
                  {nicknames[b.owner] ?? shortId(b.owner)}
                </Link>
                <Link to={`/tx/${b.signature}`} className="small">
                  bought {Number(b.amount).toLocaleString('en-US')}
                </Link>
                <span className="muted small amount">{b.holds === null ? 'could not check' : b.holds ? 'still holds some' : 'holds none now'}</span>
              </motion.li>
            ))}
          </ul>
        </details>
      )}
      <p className="muted small">
        {data.born !== null && drawn && points[0].t - data.born > 7 * 86400 && `Our price history starts on ${niceDay(points[0].t)}, so anything it did before then is missing. `}
        First buyers come from its oldest 100 transactions, and tokens can be moved between wallets, so “holds none now” may not mean sold.
      </p>
    </>
  );
}

export default function TokenLife({ mint }: { mint: string }) {
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.3 });
  const { data, error, reload } = useFetch(() => (seen ? fetchLife(mint) : new Promise<LifeResponse>(() => {})), [mint, seen]);
  return (
    <section ref={ref} className="neu-raised card life" aria-labelledby="life-heading">
      <h2 id="life-heading" className="label">
        Life story
      </h2>
      {data ? (
        <Life key={mint} data={data} />
      ) : error ? (
        <p className="muted small">
          Its story could not be read right now.{' '}
          <button type="button" className="link-button" onClick={reload}>
            Retry
          </button>
        </p>
      ) : (
        <Skeleton lines={5} />
      )}
    </section>
  );
}
