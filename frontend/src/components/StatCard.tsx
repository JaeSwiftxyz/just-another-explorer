import { motion } from 'motion/react';
import CountUp from './CountUp';

export default function StatCard({
  label,
  value,
  sub,
  tone,
  progress,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'up' | 'down';
  progress?: number;
}) {
  const color = tone && `var(--${tone})`;
  return (
    <div className="neu-raised neu-press stat">
      <span className="label">{label}</span>
      <motion.span
        className="stat-value"
        style={{ color: sub ? undefined : color }}
        initial={{ opacity: 0.4, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <CountUp value={value} />
      </motion.span>
      {sub && (
        <span className="stat-sub" style={{ color }}>
          {sub}
        </span>
      )}
      {progress !== undefined && (
        <span className="stat-gauge" aria-hidden="true">
          <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </span>
      )}
    </div>
  );
}
