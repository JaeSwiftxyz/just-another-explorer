import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import type { Why } from '../lib/api';

export default function WhyFailed({ why }: { why: Why }) {
  return (
    <motion.section className="neu-raised card alert bad" aria-label="Why it failed" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
      <h2 className="label">Why it failed</h2>
      <p>
        <strong>{why.title}.</strong> {why.detail}
      </p>
      <p className="small">
        <strong>What to try:</strong> {why.tip}
      </p>
      <p className="muted small">A failed transaction changes nothing else; only the network fee is paid. <Link to="/learn/why-swaps-fail">More on failed swaps</Link></p>
    </motion.section>
  );
}
