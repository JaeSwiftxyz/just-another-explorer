import type { TokenSafety } from '../lib/api';
import { utcTime } from '../lib/format';

const MARKS = { ok: '✓', info: 'i', warn: '!', bad: '✕' };

export default function SafetyPanel({ safety }: { safety: TokenSafety | null }) {
  return (
    <section className="neu-raised card" aria-labelledby="safety-heading">
      <h2 id="safety-heading" className="label">
        Safety checks
      </h2>
      {safety === null ? (
        <p className="muted">The checks could not be loaded. This says nothing either way about the token.</p>
      ) : (
        <>
          <ul className="rows">
            {safety.checks.map((check) => (
              <li key={check.label} className="row">
                <span className={`check-mark ${check.level}`} aria-label={check.level === 'ok' ? 'Pass' : check.level === 'info' ? 'Note' : 'Warning'}>
                  {MARKS[check.level]}
                </span>
                <span>{check.label}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">
            {safety.top_holders_pct !== null && `Top holders own ${safety.top_holders_pct}%. `}
            {safety.first_pool_at && `First traded ${utcTime(Date.parse(safety.first_pool_at) / 1000).slice(0, 10)}. `}
            Passing these checks does not make a token a good buy.
          </p>
        </>
      )}
    </section>
  );
}
