import { useEffect, useState } from 'react';
import { stillMotion } from './motion';

/** How many characters of each piece are visible once `shown` characters have been typed. */
export function revealCounts(pieces: string[], shown: number): number[] {
  let start = 0;
  return pieces.map((piece) => {
    const count = Math.max(0, Math.min(piece.length, shown - start));
    start += piece.length;
    return count;
  });
}

/** Counts up to `length` like typing, never longer than 2.6s. Instant for reduced motion. */
export function useTypewriter(text: string): [number, () => void] {
  const [shown, setShown] = useState(() => (stillMotion() ? text.length : 0));

  useEffect(() => {
    if (stillMotion()) {
      setShown(text.length);
      return;
    }
    const perChar = Math.min(18, 2600 / Math.max(1, text.length));
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const next = Math.min(text.length, Math.floor((now - started) / perChar));
      // a click to skip must not be undone by the next frame
      setShown((current) => Math.max(current, next));
      if (next < text.length) frame = requestAnimationFrame(tick);
    };
    setShown(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text]);

  return [shown, () => setShown(text.length)];
}
