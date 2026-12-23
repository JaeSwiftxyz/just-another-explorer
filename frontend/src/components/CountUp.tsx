import { useEffect, useRef, useState } from 'react';
import { countAt, firstNumber } from '../lib/count';
import { stillMotion } from '../lib/motion';

/** Counts up to a formatted value, and on to the next one when it changes. */
export default function CountUp({ value }: { value: string }) {
  const last = useRef(0);
  const [shown, setShown] = useState(() => (stillMotion() ? value : countAt(value, 0)));

  useEffect(() => {
    const from = last.current;
    last.current = firstNumber(value);
    if (stillMotion()) {
      setShown(value);
      return;
    }
    const started = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - started) / 900);
      setShown(countAt(value, 1 - (1 - t) ** 3, from));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{shown}</>;
}
