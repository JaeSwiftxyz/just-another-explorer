import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchLive, type LiveTx } from '../lib/api';
import { flowAmount } from '../lib/flow';
import { formatUsd, timeAgo } from '../lib/format';
import { applyNicknames, useNicknames } from '../lib/nicknames';
import CountUp from './CountUp';
import { Coin, symbolOf } from './MoneyFlow';

const POLL_MS = 5000;
const REFRESH_MS = 20000;
const KEEP = 15;

interface Props {
  address: string;
  name: string;
  total: number | null;
  /** balances may have moved: load them again */
  onChange: () => void;
}

/** Watches the wallet while the page is open. New transactions slide in, and their coins fly in or out. */
export default function LiveWallet({ address, name, total, onChange }: Props) {
  const [on, setOn] = useState(false);
  const [txs, setTxs] = useState<LiveTx[]>([]);
  const [lost, setLost] = useState(false);
  const nicknames = useNicknames();
  const still = useReducedMotion();
  const changed = useRef(onChange);
  changed.current = onChange;

  useEffect(() => {
    if (!on) return;
    let live = true;
    let after = '';
    let timer = 0;
    async function poll() {
      // a hidden tab stops asking and catches up when you come back
      if (!document.hidden) {
        try {
          const answer = await fetchLive(address, after);
          if (!live) return;
          after = answer.latest;
          setLost(false);
          if (answer.txs.length > 0) {
            setTxs((old) => [...[...answer.txs].reverse(), ...old].slice(0, KEEP));
            changed.current();
          }
        } catch {
          if (!live) return;
          setLost(true);
        }
      }
      timer = window.setTimeout(poll, POLL_MS);
    }
    void poll();
    // prices move even when the wallet does not
    const refresh = window.setInterval(() => !document.hidden && changed.current(), REFRESH_MS);
    return () => {
      live = false;
      clearTimeout(timer);
      clearInterval(refresh);
    };
  }, [on, address]);

  return (
    <section className={on ? 'neu-raised card live-wallet on' : 'neu-raised card live-wallet'} aria-labelledby="live-wallet-heading">
      <div className="live-head">
        <h2 id="live-wallet-heading" className="label live">
          {on && <span className="pulse" aria-hidden="true" />}
          Live
        </h2>
        <p className="muted small" role="status">
          {!on ? 'Watch this wallet as it moves. New transactions appear a few seconds after they land.' : lost ? 'Lost the connection. Trying again…' : txs.length === 0 ? 'Listening. Leave this page open.' : `Last movement ${timeAgo(txs[0].time)}`}
        </p>
        <button type="button" className={on ? 'button' : 'button primary'} aria-pressed={on} onClick={() => setOn(!on)}>
          {on ? 'Stop' : 'Go live'}
        </button>
      </div>
      {on && (
        <>
          <div className="live-stage" aria-hidden="true">
            <span className="live-side in">in</span>
            <span className="live-side out">out</span>
            <div className="neu-inset live-node">
              <img src="/explorer/assets/logos/wallet.svg" alt="" width={26} height={26} />
              <span className="mono">{name}</span>
              {total !== null && (
                <strong>
                  <CountUp value={formatUsd(total)} />
                </strong>
              )}
            </div>
            {!still &&
              txs.slice(0, 5).flatMap((tx, i) =>
                tx.moves.slice(0, 3).map((move, j) => (
                  <motion.span
                    key={tx.signature + move.mint}
                    className={move.sent ? 'live-coin out' : 'live-coin in'}
                    initial={{ left: move.sent ? '50%' : '3%', opacity: 0, scale: 0.6 }}
                    animate={{ left: move.sent ? '97%' : '50%', opacity: [0, 1, 1, 0], scale: 1 }}
                    transition={{ duration: 2.2, delay: i * 0.5 + j * 0.25, ease: 'easeInOut' }}
                  >
                    <Coin mint={move.mint} token={move.token} size={34} />
                    <b>
                      {move.sent ? '−' : '+'}
                      {flowAmount(Number(move.amount))}
                    </b>
                  </motion.span>
                )),
              )}
          </div>
          <ul className="live-list" aria-label="New transactions">
            <AnimatePresence initial={false}>
              {txs.map((tx) => (
                <motion.li key={tx.signature} layout initial={{ opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
                  <Link to={`/tx/${tx.signature}`} state={{ wallet: address }} className="row tx-row">
                    <span className="dot" style={{ background: tx.err ? 'var(--down)' : 'var(--up)' }} aria-hidden="true" />
                    <strong>{applyNicknames(tx.summary, nicknames)}</strong>
                    <span className="muted small">{timeAgo(tx.time)}</span>
                    <span className="amount">
                      {tx.moves.map((move) => (
                        <span key={move.mint} className={move.sent ? 'perp-down' : 'perp-up'}>
                          {move.sent ? '−' : '+'}
                          {flowAmount(Number(move.amount))} {symbolOf(move.mint, move.token)}{' '}
                        </span>
                      ))}
                    </span>
                  </Link>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </>
      )}
    </section>
  );
}
