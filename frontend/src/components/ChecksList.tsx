import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Check } from '../lib/api';
import { CHECK_HELP } from '../lib/checkHelp';

export const CHECK_MARKS: Record<Check['level'], string> = { ok: '✓', info: 'i', warn: '!', bad: '✕' };
const CHECK_WORDS: Record<Check['level'], string> = { ok: 'Passed', info: 'Note', warn: 'Warning', bad: 'Failed' };

/** The tick list under the short explanation: what the data confirms, flags, or cannot tell. */
export default function ChecksList({ checks }: { checks: Check[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (checks.length === 0) return null;
  return (
    <ul className="checklist" aria-label="What the data confirms">
      {checks.map((check, i) => {
        const help = CHECK_HELP[check.title];
        const shown = open === i;
        return (
          <motion.li
            key={check.title + i}
            className={`check-item ${check.level}${shown ? ' open' : ''}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 + i * 0.09, duration: 0.35, ease: 'easeOut' }}
          >
            <span className={`check-mark ${check.level}`} role="img" aria-label={CHECK_WORDS[check.level]}>
              {CHECK_MARKS[check.level]}
            </span>
            <span className="check-copy">
              <span className="check-line">
                <strong>{check.title}</strong>
                {help && (
                  <button
                    type="button"
                    className="explain-this"
                    aria-expanded={shown}
                    aria-controls={`check-help-${i}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setOpen(shown ? null : i);
                    }}
                  >
                    Explain this
                  </button>
                )}
              </span>
              <span className="check-detail">{check.detail}</span>
              <AnimatePresence initial={false}>
                {shown && help && (
                  <motion.span
                    id={`check-help-${i}`}
                    className="check-help"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                  >
                    {help.what}
                    {help.link && (
                      <>
                        {' '}
                        <Link to={help.link.to} className="hl token">
                          {help.link.label}
                        </Link>
                      </>
                    )}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          </motion.li>
        );
      })}
    </ul>
  );
}
