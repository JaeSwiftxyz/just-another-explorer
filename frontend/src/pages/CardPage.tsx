import { motion } from 'motion/react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import PageNotes from '../components/PageNotes';
import PageTransition from '../components/PageTransition';
import TradingCard from '../components/TradingCard';
import { fetchAddress } from '../lib/api';
import { shortId } from '../lib/format';
import { findId } from '../lib/names';
import { shareUrl } from '../lib/share';
import { downloadCard, downloadDuel, makeCard, playRounds, verdict, type Round, type TradeCard } from '../lib/tradeCard';
import { useFetch } from '../lib/useFetch';
import { useLap } from '../lib/useLap';
import { PAGES, usePageMeta } from '../lib/usePageMeta';

function useCard(id: string) {
  const lap = useLap(id);
  const { facts } = lap;
  const wallet = useFetch(() => (facts ? fetchAddress(id) : Promise.resolve(null)), [id, facts]);
  // without a balance the card still works, that one line just says so
  const settled = !!facts && (wallet.data !== null || wallet.error !== null);
  const held = wallet.data?.total_usd ?? null;
  const card = useMemo(() => (facts && settled ? makeCard(facts, held, id, facts.name || shortId(id)) : null), [facts, settled, held, id]);
  return { ...lap, card, empty: settled && !card };
}

function Pick({ label, button, go }: { label: string; button: string; go: (id: string) => void }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = await findId(text);
    if (found.type !== 'address') return setProblem(found.problem ?? 'That needs to be a full Solana wallet address or a .sns name.');
    setProblem('');
    setText('');
    go(found.id);
  }
  return (
    <form className="neu-raised card compare-form trade-pick" onSubmit={(e) => void submit(e)}>
      <label>
        <span className="label">{label}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste an address or .sns name" autoComplete="off" spellCheck={false} />
      </label>
      <button type="submit" className="button primary">
        {button}
      </button>
      {problem && (
        <p className="small swap-warn" role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}

const SAID: Record<Round, string> = { a: 'wins', b: 'wins', draw: 'Draw', unknown: 'Can’t tell' };

function Rounds({ a, b, rounds }: { a: TradeCard; b: TradeCard; rounds: Round[] }) {
  return (
    <div className="trade-rounds">
      <ol>
        {rounds.map((r, i) => (
          <motion.li key={a.stats[i].label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 + i * 0.5, duration: 0.35 }}>
            <strong className={r === 'a' ? 'won' : ''}>{a.stats[i].text}</strong>
            <span>
              {a.stats[i].label}
              <small>{r === 'a' || r === 'b' ? `${(r === 'a' ? a : b).name} ${SAID[r]}` : SAID[r]}</small>
            </span>
            <strong className={r === 'b' ? 'won' : ''}>{b.stats[i].text}</strong>
          </motion.li>
        ))}
      </ol>
      <motion.p className="trade-verdict" role="status" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.1 + rounds.length * 0.5, duration: 0.4, ease: [0.2, 0.9, 0.25, 1] }}>
        {verdict(a, b, rounds)}
      </motion.p>
    </div>
  );
}

export default function CardPage() {
  const { a = '', b = '' } = useParams();
  const navigate = useNavigate();
  const first = useCard(a);
  // one wallet at a time: the node only allows so many pages a second
  const second = useCard(first.card ? b : '');
  const [copied, setCopied] = useState('');
  const rounds = useMemo(() => (first.card && second.card ? playRounds(first.card, second.card) : null), [first.card, second.card]);
  usePageMeta(a ? `${first.card?.name ?? shortId(a)} trading card | Just Another Explorer` : PAGES['/card'].title, PAGES['/card'].description);
  const link = window.location.origin + window.location.pathname;
  const shared = rounds ? `${verdict(first.card!, second.card!, rounds)}. Solana wallets as trading cards:` : first.card ? `${first.card.name} is the ${first.card.animal}. ${first.card.rarity}. What’s your Solana wallet?` : '';
  const error = first.error ?? second.error;
  const empty = first.empty ? a : second.empty ? b : '';
  return (
    <PageTransition>
      <h1>Just Another Trading Card</h1>
      <p className="muted swap-intro">{b ? 'Six rounds. The higher number wins each one.' : 'Any wallet becomes a card. Every number on it is real, and the animal comes from how the wallet behaves.'}</p>
      {!a && <Pick label="Whose card?" button="Make the card" go={(id) => navigate(`/card/${id}`)} />}
      {error ? (
        <ErrorPanel error={error} onRetry={first.error ? first.retry : second.retry} />
      ) : empty ? (
        <p className="neu-raised card">
          <span className="mono">{shortId(empty)}</span> has never made a transaction, so there is nothing to put on a card yet.
        </p>
      ) : (
        a && (
          <>
            <div className={b ? 'trade-table duel' : 'trade-table'}>
              <TradingCard key={a} card={first.card} progress={first.progress} />
              {b && (rounds ? <Rounds key={`${a}${b}`} a={first.card!} b={second.card!} rounds={rounds} /> : <p className="trade-vs">VS</p>)}
              {b && <TradingCard key={`${b}-2`} card={second.card} progress={second.progress} />}
              {!b && (
                <div className="trade-side">
                  <Pick label="Play it against another wallet" button="Play" go={(id) => navigate(`/card/${a}/${id}`)} />
                  <p className="muted small">The frame shows the rarity: Common, Uncommon, Rare, Epic or Legendary. It comes from the six numbers on the card, not from how many wallets have the same one.</p>
                  <p className="muted small">In the wallet is SOL and verified tokens right now, without staked SOL or perps. Went through is the share of transactions that did not fail. A plus sign means the wallet was too busy to read past its newest 20,000 transactions, so the real number may be higher.</p>
                  <Link to={`/address/${a}`} className="button">
                    See the wallet
                  </Link>
                </div>
              )}
            </div>
            {first.card && (!b || rounds) && (
              <div className="lap-actions">
                <button type="button" className="button primary" onClick={() => void (rounds ? downloadDuel(first.card!, second.card!, rounds) : downloadCard(first.card!))}>
                  Download picture
                </button>
                <a className="button" href={shareUrl(shared, link)} target="_blank" rel="noopener noreferrer">
                  Share on X
                </a>
                <button type="button" className="button" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(link))}>
                  {copied === link ? 'Link copied' : 'Copy link'}
                </button>
              </div>
            )}
            {b && rounds && <Pick label="Play the first card against someone else" button="Play" go={(id) => navigate(`/card/${a}/${id}`)} />}
          </>
        )
      )}
      <PageNotes path="/card" />
    </PageTransition>
  );
}
