import { chartPath } from '../lib/chart';

const W = 600;
const H = 140;

export default function TpsChart({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const low = Math.min(...points);
  const high = Math.max(...points);
  return (
    <section className="neu-raised card chart-card" aria-label="Transactions per second">
      <h2 className="label">Transactions per second, last {points.length} minutes</h2>
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Between ${low} and ${high} transactions per second`}>
        <path d={chartPath(points, W, H)} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <div className="chart-axis muted small">
        <span>Low {low.toLocaleString('en-US')}</span>
        <span>High {high.toLocaleString('en-US')}</span>
      </div>
    </section>
  );
}
