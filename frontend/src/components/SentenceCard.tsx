import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiRequestError, explain, type Check, type Sentence } from '../lib/api';
import { formatUsd } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import { revealCounts, useTypewriter } from '../lib/reveal';
import { richSentence, type SentenceContext } from '../lib/sentence';
import ChecksList from './ChecksList';

function failure(error: string | null): string {
  switch (error) {
    case 'rate-limited':
      return 'too many sentences this hour — try again shortly.';
    case 'no-key':
      return 'the writer is not configured.';
    default:
      return 'the writer did not answer.';
  }
}

const NONE: SentenceContext = { addresses: [], names: {}, tokens: {}, prices: {} };

export default function SentenceCard({
  sentence,
  id,
  kind,
  context = NONE,
  gist = '',
  checks = [],
}: {
  sentence: Sentence;
  id: string;
  kind: 'tx' | 'block';
  context?: SentenceContext;
  gist?: string;
  checks?: Check[];
}) {
  const [current, setCurrent] = useState(sentence);
  const [pending, setPending] = useState(false);
  const [beginner, setBeginner] = useState<Sentence | null>(null);
  const [simple, setSimple] = useState(false);
  const [trouble, setTrouble] = useState('');

  // a transaction with a short line shows that, typed out, over the tick list; blocks keep the full sentence
  const long = gist !== '';
  const typedText = long ? gist : current.text;
  const full = simple && beginner ? beginner.text : current.text;
  const nicknames = useNicknames();
  const segments = richSentence(typedText, { ...context, nicknames });
  // a nickname changes the length, so typing counts what is actually on screen
  const written = segments.map((s) => s.text).join('');
  const [shown, skip] = useTypewriter(written);
  const counts = revealCounts(segments.map((s) => s.text), shown);
  const typing = shown < written.length;
  const hasUsd = segments.some((s) => s.usd !== undefined);
  // untyped text stays in place but invisible, so nothing jumps and screen readers get it all
  const part = (piece: string, count: number) =>
    count >= piece.length ? (
      piece
    ) : (
      <>
        {piece.slice(0, count)}
        {count > 0 && <span className="caret" aria-hidden="true" />}
        <span className="untyped">{piece.slice(count)}</span>
      </>
    );

  async function toggleSimple() {
    setTrouble('');
    if (simple || beginner) {
      setSimple(!simple);
      return;
    }
    setPending(true);
    try {
      const next = await explain(id, kind, true);
      if (next.text) {
        setBeginner(next);
        setSimple(true);
      } else setTrouble(failure(next.error));
    } catch (e) {
      setTrouble(failure(e instanceof ApiRequestError ? e.code : 'offline'));
    }
    setPending(false);
  }

  async function retry() {
    setPending(true);
    try {
      setCurrent(await explain(id, kind));
    } catch (e) {
      setCurrent({ text: '', cached: false, error: e instanceof ApiRequestError ? e.code : 'offline' });
    }
    setPending(false);
  }

  return (
    <div className={long ? 'neu-raised card sentence short' : 'neu-raised card sentence'} aria-live="polite" onClick={typing ? skip : undefined}>
      {current.text ? (
        <>
          <p className={long ? 'gist' : undefined}>
            {segments.map((s, i) =>
              s.href ? (
                <span key={i}>
                  <Link to={s.href} className={counts[i] > 0 ? `hl ${s.type}` : 'untyped'}>
                    {part(s.text, counts[i])}
                  </Link>
                  {s.usd !== undefined && (
                    <span className={counts[i] >= s.text.length ? 'usd' : 'usd untyped'}> {s.usd < 0.01 ? '<$0.01' : `≈ ${formatUsd(s.usd)}`}</span>
                  )}
                </span>
              ) : (
                <span key={i}>{part(s.text, counts[i])}</span>
              ),
            )}
          </p>
          {hasUsd && <p className="muted small usd-note">USD at today's prices</p>}
          {long && <ChecksList checks={checks} />}
          {long && (
            <details className="full-text">
              <summary>{simple ? 'Full explanation, in simple words' : 'Full explanation'}</summary>
              <div className="full-body">
                <p>
                  {richSentence(full, { ...context, nicknames }).map((s, i) =>
                    s.href ? (
                      <span key={i}>
                        <Link to={s.href} className={`hl ${s.type}`}>
                          {s.text}
                        </Link>
                        {s.usd !== undefined && <span className="usd"> {s.usd < 0.01 ? '<$0.01' : `≈ ${formatUsd(s.usd)}`}</span>}
                      </span>
                    ) : (
                      <span key={i}>{s.text}</span>
                    ),
                  )}
                </p>
              </div>
            </details>
          )}
          <button type="button" className="neu-raised neu-press button simple-toggle" aria-pressed={simple} disabled={pending} onClick={toggleSimple}>
            {pending ? 'Rewriting…' : simple ? 'Back to the short version' : 'Explain like I’m new'}
          </button>
          {trouble && <p className="muted small">Could not rewrite it: {trouble}</p>}
        </>
      ) : (
        <>
          <p className="muted">{failure(current.error)}</p>
          <button type="button" className="neu-raised neu-press button" disabled={pending} onClick={retry}>
            Try the sentence again
          </button>
        </>
      )}
    </div>
  );
}
