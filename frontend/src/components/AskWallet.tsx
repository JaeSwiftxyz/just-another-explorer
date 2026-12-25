import { AnimatePresence, motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiRequestError, apiErrorMessage, askWallet, type AskResponse } from '../lib/api';
import { niceDay } from '../lib/format';

/** "first · bought · BONK": how the question was understood, so a misreading is easy to spot. */
const understood = (read: NonNullable<AskResponse['read']>) =>
  [read.find, read.action === 'any' ? null : read.action, read.token, read.who && `with ${read.who}`, read.since && `from ${read.since}`, read.until && `until ${read.until}`].filter(Boolean).join(' · ');

export default function AskWallet({ address, token }: { address: string; token: string }) {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [reply, setReply] = useState<{ q: string; data: AskResponse } | null>(null);
  const ideas = [`When did it first buy ${token}?`, 'What was its biggest payment?', 'How many swaps did it make this month?', 'How much SOL has it sent to Binance?'];

  async function ask(q: string) {
    setQuestion(q);
    setBusy(true);
    setProblem('');
    setReply(null);
    try {
      setReply({ q, data: await askWallet(address, q) });
    } catch (e) {
      setProblem(e instanceof ApiRequestError ? apiErrorMessage(e.code, e.status) : 'Something went wrong. Try again.');
    }
    setBusy(false);
  }

  return (
    <section className="neu-raised card ask" aria-labelledby="ask-heading">
      <h2 id="ask-heading" className="label">
        Ask this wallet
      </h2>
      <form
        className="tool-form"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (question.trim()) void ask(question.trim());
        }}
      >
        <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} placeholder="Ask about anything it did" aria-label="Your question about this wallet" />
        <button type="submit" className="button primary" disabled={busy || question.trim() === ''}>
          {busy ? 'Looking…' : 'Ask'}
        </button>
      </form>
      <div className="examples">
        {ideas.map((idea) => (
          <button key={idea} type="button" className="button" disabled={busy} onClick={() => void ask(idea)}>
            {idea}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {busy && (
          <p className="ask-wait muted">
            <i aria-hidden="true" />
            <i aria-hidden="true" />
            <i aria-hidden="true" /> Reading its transactions
          </p>
        )}
        {problem && <p className="swap-warn ask-answer">{problem}</p>}
        <AnimatePresence>
          {reply && (
            <motion.div key={reply.q} className="ask-answer" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
              <p className="ask-text">{reply.data.answer}</p>
              {reply.data.evidence.length > 0 && (
                <ul className="rows">
                  {reply.data.evidence.map((e, i) => (
                    <motion.li key={e.signature} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.07 }}>
                      <Link to={`/tx/${e.signature}`} state={{ wallet: address }} className="row tx-row">
                        <strong>{e.text}</strong>
                        <span className="amount muted">{niceDay(e.time)}</span>
                      </Link>
                    </motion.li>
                  ))}
                </ul>
              )}
              <p className="muted small">
                {reply.data.read && `Read as: ${understood(reply.data.read)}. `}
                {reply.data.note} {reply.data.read && 'The answer is worked out from the transactions; AI only reads your question.'}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
