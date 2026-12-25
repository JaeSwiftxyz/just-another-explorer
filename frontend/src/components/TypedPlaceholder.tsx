import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';

export const PREFIX = 'Paste a Solana ';
export const WORDS = ['transaction', 'address', 'token', 'contract', 'block', 'wallet', '.sns name'];

/** Placeholder for the search box: "Paste a Solana" types itself, then the last word scrolls through options. */
export default function TypedPlaceholder() {
  const [typed, setTyped] = useState(0);
  const [index, setIndex] = useState(0);
  const still = typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  useEffect(() => {
    if (still) return;
    const timer = window.setInterval(() => setTyped((n) => (n < PREFIX.length ? n + 1 : n)), 55);
    return () => window.clearInterval(timer);
  }, [still]);

  useEffect(() => {
    if (still || typed < PREFIX.length) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % WORDS.length), 1700);
    return () => window.clearInterval(timer);
  }, [still, typed]);

  if (still) {
    return (
      <span className="typed-ph" aria-hidden="true">
        {PREFIX}transaction, address, token or block
      </span>
    );
  }

  return (
    <span className="typed-ph" aria-hidden="true">
      <span className="typed-prefix">{PREFIX.slice(0, typed)}</span>
      <span className="typed-slot">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={WORDS[index]}
            className="typed-word"
            initial={{ y: '110%' }}
            animate={{ y: '0%' }}
            exit={{ y: '-110%' }}
            transition={{ duration: 0.24, ease: 'easeInOut' }}
          >
            {WORDS[index]}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className="typed-caret" />
    </span>
  );
}
