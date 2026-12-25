import { useInView } from 'motion/react';
import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { chartPath, chartPoints, nearestIndex } from '../lib/chart';

const W = 600;
const H = 200;
const PAD = 8;

interface Props {
  values: number[];
  label: string;
  /** the point being read, or null */
  at: number | null;
  onAt: (index: number | null) => void;
  /** the line draws itself again when this changes; new values alone never replay it */
  drawKey?: string;
  height?: number;
}

/** A line that draws itself in once, with a crosshair for reading values by pointer or arrow keys. */
export default function LineChart({ values, label, at, onAt, drawKey = '', height = 200 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.25 });
  const fill = useId();
  if (values.length < 2) return null;
  const line = chartPath(values, W, H, PAD);
  const points = chartPoints(values, W, H, PAD);
  const last = points.length - 1;
  const place = ([x, y]: [number, number]) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` });
  const read = at === null ? null : points[Math.min(at, last)];

  function move(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    onAt(nearestIndex(((event.clientX - box.left) / box.width) * W, W, PAD, values.length));
  }

  function step(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    onAt(Math.max(0, Math.min(last, (at ?? last) + (event.key === 'ArrowLeft' ? -1 : 1))));
  }

  return (
    <div
      ref={ref}
      className={seen ? 'line-chart seen' : 'line-chart'}
      style={{ height }}
      role="img"
      aria-label={`${label}. Use the left and right arrow keys to read values.`}
      tabIndex={0}
      onPointerMove={move}
      onPointerDown={move}
      onPointerLeave={() => onAt(null)}
      onBlur={() => onAt(null)}
      onKeyDown={step}
    >
      <svg key={drawKey} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity=".26" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L ${points[last][0]} ${H} L ${points[0][0]} ${H} Z`} fill={`url(#${fill})`} />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span key={`end-${drawKey}`} className="chart-end" style={place(points[last])} aria-hidden="true" />
      {read && (
        <>
          <span className="chart-cross" style={{ left: place(read).left }} aria-hidden="true" />
          <span className="chart-dot" style={place(read)} aria-hidden="true" />
        </>
      )}
    </div>
  );
}
