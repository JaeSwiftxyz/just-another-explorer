import { chartPath } from '../lib/chart';

/** A tiny price line that draws itself in. The numbers beside it carry the meaning, so it is hidden from screen readers. */
export default function Spark({ values, up }: { values: number[]; up: boolean }) {
  if (values.length < 2) return null;
  const line = chartPath(values, 120, 34, 2);
  return (
    <svg className="spark" viewBox="0 0 120 34" preserveAspectRatio="none" aria-hidden="true" style={{ color: up ? 'var(--up)' : 'var(--down)' }}>
      <path className="spark-fill" d={`${line} L 118 34 L 2 34 Z`} />
      <path className="spark-line" d={line} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
