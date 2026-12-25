import { motion, useInView, useReducedMotion } from 'motion/react';
import { Fragment, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { Flow, TokenView } from '../lib/api';
import { flowAmount, flowMap, type Lane } from '../lib/flow';
import { formatUsd, shortId } from '../lib/format';
import Monogram from './Monogram';

const WSOL = 'So11111111111111111111111111111111111111112';
const LEG_S = 1.15;
const COINS = [0, 1, 2];

export const symbolOf = (mint: string, token: TokenView) => (mint === WSOL ? 'SOL' : (token.known && token.symbol) || 'tokens');

export function Coin({ mint, token, size }: { mint: string; token: TokenView; size: number }) {
  const logo = mint === WSOL ? '/explorer/assets/logos/sol.svg' : token.logo;
  return logo ? <img src={logo} alt="" width={size} height={size} /> : <Monogram text={symbolOf(mint, token)} seed={mint} size={size} />;
}

/** One pool-to-pool path. A single coin travels it end to end and turns into the next token at every stop. */
function Route({ path, wallet, name, live }: { path: Flow[]; wallet: string; name: (address: string) => string; live: boolean }) {
  const period = path.length * LEG_S + 0.8;
  const stop = (address: string, arrives: number) => (
    <motion.span
      className="route-stop"
      animate={live && arrives >= 0 ? { scale: [1, 1.07, 1] } : { scale: 1 }}
      transition={live && arrives >= 0 ? { duration: 0.4, delay: arrives, repeat: Infinity, repeatDelay: period - 0.4 } : { duration: 0 }}
    >
      <Link to={`/address/${address}`} className={address === wallet ? 'neu-inset route-node wallet' : 'neu-inset route-node'}>
        {address === wallet && <img src="/explorer/assets/logos/wallet.svg" alt="" width={16} height={16} />}
        <span className="mono">{name(address)}</span>
      </Link>
    </motion.span>
  );
  return (
    <li className="route">
      {stop(path[0].from, -1)}
      {path.map((flow, i) => (
        <Fragment key={i}>
          <span className="route-leg">
            <Link to={`/token/${flow.mint}`} className="route-amount">
              {flowAmount(Number(flow.amount))} {symbolOf(flow.mint, flow.token)}
            </Link>
            <span className="route-track" aria-hidden="true">
              <motion.span
                className="route-rail"
                initial={{ '--at': 0.5, opacity: 1 }}
                animate={live ? { '--at': [0, 1], opacity: [0, 1, 1, 0] } : { '--at': 0.5, opacity: 1 }}
                transition={
                  live
                    ? { duration: LEG_S, delay: i * LEG_S, repeat: Infinity, repeatDelay: period - LEG_S, ease: 'easeInOut', opacity: { duration: LEG_S, delay: i * LEG_S, repeat: Infinity, repeatDelay: period - LEG_S, times: [0, 0.12, 0.88, 1] } }
                    : { duration: 0 }
                }
              >
                <Coin mint={flow.mint} token={flow.token} size={24} />
              </motion.span>
            </span>
          </span>
          {stop(flow.to, (i + 1) * LEG_S)}
        </Fragment>
      ))}
    </li>
  );
}

interface Props {
  flows: Flow[];
  names: Record<string, string>;
  signers: string[];
  prices?: Record<string, number>;
  /** the wallet page this transaction was opened from, if any */
  viewed?: string;
  /** what to call the wallet on the left, when it is neither the one you came from nor a signer */
  caption?: string;
}

export default function MoneyFlow({ flows, names, signers, prices = {}, viewed, caption }: Props) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref);
  const still = useReducedMotion();
  if (flows.length === 0) return null;
  const { wallet, stops, routes, rest } = flowMap(flows, signers, viewed);
  const name = (address: string) => names[address] ?? shortId(address);

  const lane = (l: Lane, i: number, to: string) => {
    const symbol = symbolOf(l.mint, l.token);
    const usd = prices[l.mint] ? prices[l.mint] * l.amount : null;
    return (
      <Link key={i} to={`/token/${l.mint}`} className={l.sent ? 'flow-lane sent' : 'flow-lane received'}>
        <span className="lane-label">
          <span className="lane-way">{l.sent ? 'Sent' : 'Received'}</span>
          <strong>
            {flowAmount(l.amount)} {symbol}
          </strong>
          {usd !== null && usd >= 0.01 && <span className="muted small">≈ {formatUsd(usd)}</span>}
          <span className="sr-only">{l.sent ? ` to ${to}` : ` from ${to}`}</span>
        </span>
        <span className="lane-track" aria-hidden="true">
          {COINS.map((n) => (
            <span key={n} className="lane-rail" style={{ animationDelay: `${n * -1.4 - i * 0.6}s` }}>
              <span className="lane-coin" style={{ animationDelay: `${n * -0.7}s` }}>
                <Coin mint={l.mint} token={l.token} size={32} />
              </span>
            </span>
          ))}
        </span>
      </Link>
    );
  };

  return (
    <section ref={ref} className={inView ? 'neu-raised card money-flow' : 'neu-raised card money-flow idle'} aria-labelledby="flow-heading">
      <h2 id="flow-heading" className="label">
        Money flow
      </h2>
      <div className="flow-stage">
        <Link to={`/address/${wallet}`} className="neu-inset flow-node wallet" style={{ gridRow: `1 / span ${stops.length}` }}>
          <img src="/explorer/assets/logos/wallet.svg" alt="" width={30} height={30} />
          <span className="mono">{name(wallet)}</span>
          <span className="muted small">{caption ?? (wallet === viewed ? 'the wallet you came from' : signers.includes(wallet) ? 'signer' : 'wallet')}</span>
        </Link>
        {stops.map((stop, i) => {
          const single = stop.addresses.length === 1;
          const label = single ? name(stop.addresses[0]) : `${stop.addresses.length} addresses`;
          return (
            <Fragment key={i}>
              <div className="flow-lanes">{stop.lanes.map((l, j) => lane(l, j, label))}</div>
              {single ? (
                <Link to={`/address/${stop.addresses[0]}`} className="neu-inset flow-node">
                  <img src="/explorer/assets/logos/wallet.svg" alt="" width={30} height={30} />
                  <span className="mono">{label}</span>
                  {signers.includes(stop.addresses[0]) && <span className="muted small">signer</span>}
                </Link>
              ) : (
                <div className="neu-inset flow-node">
                  <svg className="flow-market" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 8h14m-4-4 4 4-4 4M20 16H6m4-4-4 4 4 4" />
                  </svg>
                  <strong>Swap route</strong>
                  <span className="muted small">{label}</span>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
      {routes.length > 0 && (
        <div className="flow-routes">
          <h3 className="label">{routes.length === 1 ? 'The route it took' : `The swap was split ${routes.length} ways`}</h3>
          <ol>
            {routes.map((path, i) => (
              <Route key={i} path={path} wallet={wallet} name={name} live={inView && !still} />
            ))}
          </ol>
        </div>
      )}
      {rest.length > 0 && (
        <div className="flow-rest">
          <h3 className="label">Also moved</h3>
          <ul>
            {rest.map((flow, i) => (
              <li key={i} className="row small">
                <Coin mint={flow.mint} token={flow.token} size={18} />
                <Link to={`/token/${flow.mint}`} className="hl amount">
                  {flowAmount(Number(flow.amount))} {symbolOf(flow.mint, flow.token)}
                </Link>
                <Link to={`/address/${flow.from}`} className="hl address mono">
                  {name(flow.from)}
                </Link>
                <span className="muted">to</span>
                <Link to={`/address/${flow.to}`} className="hl address mono">
                  {name(flow.to)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="muted small">Worked out from balance changes: who lost and who gained.{Object.keys(prices).length > 0 && ' USD at today’s prices.'}</p>
    </section>
  );
}
