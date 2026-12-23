import { motion } from 'motion/react';
import type { Warning } from '../lib/api';

export default function Warnings({ warnings }: { warnings: Warning[] }) {
  if (warnings.length === 0) return null;
  return (
    <motion.section className="neu-raised card alert warn" aria-label="Warnings" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
      <h2 className="label">Look out</h2>
      <ul>
        {warnings.map((w) => (
          <li key={w.title}>
            <strong>{w.title}.</strong> {w.detail}
            {w.addresses?.map((address) => (
              <span key={address} className="mono small alert-address">
                {address}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </motion.section>
  );
}
