import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { fetchTokenChart, type ChartRange } from '../lib/api';
import { CANDLE_LABEL, chartPath, nearestIndex } from '../lib/chart';
import { formatPrice, utcTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';

const W = 600;
const H = 170;
const PAD = 8;
const RANGES: ChartRange[] = ['24h', '7d', '30d', '1y'];
// the server caches candles for 8 seconds, so polling faster would only get the same answer
const POLL_MS = 8000;

export default function PriceChart({ mint }: { mint: string }) {
  const [range, setRange] = useState<ChartRange>('24h');
  const [at, setAt] = useState<number | null>(null);
  const { data, error, loading, reload } = useFetch(() => fetchTokenChart(mint, range), [mint, range]);

  // keep the newest candle live; a hidden tab asks for nothing
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) reload();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [reload]);

  const points = data?.points ?? [];
  const closes = points.map((point) => point.c);
  const low = Math.min(...closes);
  const high = Math.max(...closes);
  const hovered = at === null ? undefined : points[at];
  const x = at === null ? 0 : PAD + (at * (W - PAD * 2)) / Math.max(1, points.length - 1);
  const y = !hovered ? 0 : high === low ? H / 2 : H - PAD - ((hovered.c - low) / (high - low)) * (H - PAD * 2);
  const date = (t: number) => (range === '24h' || range === '7d' ? utcTime(t).replace(/:\d\d UTC$/, ' UTC') : utcTime(t).slice(0, 10));

  function move(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setAt(nearestIndex(((event.clientX - box.left) / box.width) * W, W, PAD, points.length));
  }

  function step(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const from = at ?? points.length - 1;
    setAt(Math.max(0, Math.min(points.length - 1, from + (event.key === 'ArrowLeft' ? -1 : 1))));
  }

  return (
    <section className="neu-raised card chart-card" aria-label="Price chart">
      <div className="chart-head">
        <h2 className="label">Price</h2>
        <div className="chart-range" role="group" aria-label="Chart range">
          {RANGES.map((option) => (
            <button
              key={option}
              type="button"
              className={option === range ? 'range-btn active' : 'range-btn'}
              aria-pressed={option === range}
              onClick={() => {
                setRange(option);
                setAt(null);
              }}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
      {loading && !data ? (
        <p className="muted small">Loading chart…</p>
      ) : error && !data ? (
        <p className="muted small">{error.status === 404 ? 'No price history for this token.' : 'Chart unavailable right now.'}</p>
      ) : closes.length === 0 ? (
        <p className="muted small">No price history for this token.</p>
      ) : (
        <>
          <p className="chart-readout" aria-live="polite">
            <strong>{formatPrice(hovered ? hovered.c : closes[closes.length - 1])}</strong>{' '}
            <span className="muted small">{hovered ? date(hovered.t) : 'latest'}</span>
            <span className="muted small chart-live">
              <span className="pulse" aria-hidden="true" /> {CANDLE_LABEL[range]} · updates every {POLL_MS / 1000}s
            </span>
          </p>
          <svg
            className="chart-svg"
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`${range} price chart. Use the left and right arrow keys to read values.`}
            tabIndex={0}
            onPointerMove={move}
            onPointerDown={move}
            onPointerLeave={() => setAt(null)}
            onKeyDown={step}
          >
            <path d={chartPath(closes, W, H, PAD)} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {hovered && (
              <>
                <line x1={x} x2={x} y1={0} y2={H} stroke="var(--muted)" strokeDasharray="4 4" />
                <circle cx={x} cy={y} r="4.5" fill="var(--accent)" />
              </>
            )}
          </svg>
          <div className="chart-axis muted small">
            <span>{date(points[0].t)}</span>
            <span>
              Low {formatPrice(low)} · High {formatPrice(high)}
            </span>
            <span>{date(points[points.length - 1].t)}</span>
          </div>
        </>
      )}
    </section>
  );
}
