import { motion, useInView } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { nextHash } from '../../lib/history';
import { stillMotion } from '../../lib/motion';

interface Step {
  n: number;
  hash: string;
  message?: string;
}

/** The whitepaper's idea, running for real: each line is the SHA-256 of the line before it. */
export default function HashChain() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const [on, setOn] = useState(() => !stillMotion());
  const [steps, setSteps] = useState<Step[]>([{ n: 0, hash: 'Solana' }]);
  const [text, setText] = useState('');
  const waiting = useRef('');
  const last = steps[steps.length - 1];
  const [stamped, setStamped] = useState<Step | null>(null);

  useEffect(() => {
    if (!on || !inView) return;
    let live = true;
    const timer = setTimeout(async () => {
      const message = waiting.current;
      const hash = await nextHash(last.hash, message);
      if (!live) return;
      waiting.current = '';
      const step = { n: last.n + 1, hash, message: message || undefined };
      if (message) setStamped(step);
      setSteps((all) => [...all, step].slice(-6));
    }, 900);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [on, inView, last]);

  function stamp(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    waiting.current = text.trim();
    setText('');
    setOn(true);
  }

  return (
    <div ref={ref} className="hash-chain">
      <h3>Try it: a clock made of maths</h3>
      <p className="muted small">Every line is worked out from the line above it, in your browser, right now. Add a message and it is locked into its place for good.</p>
      <ol aria-label="The latest steps in the chain">
        {steps.map((s) => (
          <motion.li key={s.n} className={s.message ? 'stamped' : undefined} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35 }}>
            <span className="muted">{s.n}</span>
            <code>{s.n === 0 ? `start: “${s.hash}”` : `${s.hash.slice(0, 24)}…`}</code>
            {s.message && <strong>“{s.message}”</strong>}
          </motion.li>
        ))}
      </ol>
      <form onSubmit={stamp}>
        <label className="sr-only" htmlFor="hash-message">
          Message to add
        </label>
        <input id="hash-message" value={text} maxLength={40} placeholder="Type a message" onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="button">
          Add to the chain
        </button>
        <button type="button" className="neu-raised neu-press button" onClick={() => setOn(!on)}>
          {on ? 'Pause' : 'Start'}
        </button>
      </form>
      <p className="small muted" role="status">
        {stamped ? `“${stamped.message}” was added at step ${stamped.n}. Nobody can move it to a different step without redoing everything after it.` : ''}
      </p>
    </div>
  );
}
