import { motion } from 'motion/react';
import type { TxValue } from '../lib/api';
import { formatUsd, pct, utcTime } from '../lib/format';

function Panel({ title, sub, values, field }: { title: string; sub: string; values: TxValue[]; field: 'then_usd' | 'now_usd' }) {
  return (
    <section className="neu-raised card value-panel" aria-label={title}>
      <h2 className="label">{title}</h2>
      <p className="muted small">{sub}</p>
      <ul className="value-list">
        {values.map((v, i) => {
          const change = field === 'now_usd' && v.then_usd && v.now_usd !== null ? ((v.now_usd - v.then_usd) / v.then_usd) * 100 : null;
          return (
            <li key={i}>
              <span className="muted small">
                {v.direction === 'out' ? 'Sent' : 'Received'} {v.amount} {v.symbol}
              </span>
              <span className="value-usd">
                {v[field] === null ? 'no price' : v[field]! > 0 && v[field]! < 0.01 ? '<$0.01' : formatUsd(v[field])}
                {change !== null && Math.abs(change) >= 0.1 && (
                  <span className="small" style={{ color: change > 0 ? 'var(--up)' : 'var(--down)' }}>
                    {' '}
                    {pct(change)}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function ValuePanels({ values, time }: { values: TxValue[]; time: number | null }) {
  if (values.length === 0) return null;
  return (
    <motion.div className="value-panels" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
      <Panel title="Value at the time" sub={time === null ? 'time unknown' : utcTime(time)} values={values} field="then_usd" />
      <Panel title="Value today" sub="current price" values={values} field="now_usd" />
    </motion.div>
  );
}
