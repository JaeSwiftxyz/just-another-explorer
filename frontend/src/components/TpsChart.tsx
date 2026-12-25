import { useState } from 'react';
import LineChart from './LineChart';

export default function TpsChart({ points }: { points: number[] }) {
  const [at, setAt] = useState<number | null>(null);
  if (points.length < 2) return null;
  const low = Math.min(...points);
  const high = Math.max(...points);
  const last = points.length - 1;
  const index = at === null ? last : Math.min(at, last);
  const ago = last - index;
  return (
    <section className="neu-raised card chart-card" aria-label="Transactions per second">
      <h2 className="label">Transactions per second, last {points.length} minutes</h2>
      <p className="chart-readout" aria-live="polite">
        <strong>{points[index].toLocaleString('en-US')}</strong> <span className="muted small">{ago === 0 ? 'latest' : `${ago} min ago`}</span>
      </p>
      <LineChart values={points} at={at} onAt={setAt} height={170} label={`Between ${low} and ${high} transactions per second`} />
      <div className="chart-axis muted small">
        <span>Low {low.toLocaleString('en-US')}</span>
        <span>High {high.toLocaleString('en-US')}</span>
      </div>
    </section>
  );
}
