import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchBlocks, type TickerBlock } from '../../lib/api';

export default function BlockTicker() {
  const [blocks, setBlocks] = useState<TickerBlock[]>([]);

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    async function poll() {
      // a hidden tab has nobody watching, so it asks for nothing
      if (!document.hidden) {
        try {
          const next = (await fetchBlocks()).blocks;
          if (!stopped) {
            setBlocks((old) => [...new Map([...old, ...next].map((b) => [b.slot, b])).values()].sort((a, b) => b.slot - a.slot).slice(0, 8));
          }
        } catch {
          // the next poll tries again
        }
      }
      if (!stopped) timer = window.setTimeout(poll, 5000);
    }
    void poll();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, []);

  if (blocks.length === 0) return null;
  const busiest = Math.max(1, ...blocks.map((b) => b.tx_count));
  return (
    <section className="home-section" aria-labelledby="ticker-heading">
      <h2 id="ticker-heading" className="label live">
        <span className="pulse" aria-hidden="true" />
        Latest blocks
      </h2>
      <ul className="ticker">
        <AnimatePresence initial={false}>
          {blocks.map((block) => (
            <motion.li key={block.slot} layout initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
              <Link to={`/block/${block.slot}`} className="neu-raised tile">
                <span className="muted small mono">{block.slot.toLocaleString('en-US')}</span>
                <strong className="tile-value">{block.tx_count.toLocaleString('en-US')}</strong>
                <span className="muted small">transactions</span>
                <span className="tile-meter" aria-hidden="true">
                  <span style={{ width: `${(block.tx_count / busiest) * 100}%` }} />
                </span>
              </Link>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}
