import { getWalletAccountFeature, useWallets } from '@wallet-standard/react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Monogram from '../components/Monogram';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import WalletButton from '../components/WalletButton';
import { ApiRequestError, buildSwap, fetchAddress, fetchSwapFee, fetchSwapQuote, fetchToken, searchTokens, type SwapFee, type SwapQuote } from '../lib/api';
import { formatUsd, shortId } from '../lib/format';
import { base58, base64ToBytes, fromRawAmount, maxSwapAmount, toRawAmount } from '../lib/swap';
import { usePageMeta } from '../lib/usePageMeta';
import { solanaWallets } from '../lib/wallets';

const WSOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

interface Pick {
  mint: string;
  symbol: string;
  name: string;
  logo: string | null;
  decimals: number;
  known: boolean;
}

const SOL: Pick = { mint: WSOL, symbol: 'SOL', name: 'Solana', logo: '/explorer/assets/logos/sol.svg', decimals: 9, known: true };
const USD_COIN: Pick = { mint: USDC, symbol: 'USDC', name: 'USD Coin', logo: `/explorer/logo/token/${USDC}`, decimals: 6, known: true };
const SLIPS = [50, 100, 200, 500];

function TokenIcon({ token, size = 28 }: { token: Pick; size?: number }) {
  return token.logo ? <img src={token.logo} alt="" width={size} height={size} className="token-logo" /> : <Monogram text={token.symbol || '?'} seed={token.mint} size={size} />;
}

/** Search for a token by symbol, name or mint address and pick it. */
function TokenPicker({ onPick, onClose }: { onPick: (t: Pick) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ mint: string; symbol: string; name: string; logo: string | null }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setHits([]);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      searchTokens(query).then(
        (r) => live && setHits(r.tokens),
        () => live && setHits([]),
      );
    }, 220);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);

  async function choose(mint: string) {
    setLoading(true);
    setError('');
    try {
      const t = await fetchToken(mint);
      onPick({ mint: t.mint, symbol: t.token.symbol || shortId(t.mint), name: t.token.name || t.token.symbol || '', logo: t.token.logo, decimals: t.decimals, known: t.token.known });
    } catch {
      setError('Could not load that token. Try again.');
    }
    setLoading(false);
  }

  return (
    <div className="swap-picker neu-raised" role="dialog" aria-label="Choose a token">
      <div className="swap-picker-head">
        <input autoFocus type="text" placeholder="Search symbol, name or mint address" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search for a token" />
        <button type="button" className="button icon" aria-label="Close token search" onClick={onClose}>
          ✕
        </button>
      </div>
      {q.trim().length >= 2 && hits.length === 0 && <p className="muted small">No tokens match “{q.trim()}”.</p>}
      {hits.length > 0 && (
        <ul className="swap-hits">
          {hits.map((t) => (
            <li key={t.mint}>
              <button type="button" disabled={loading} onClick={() => choose(t.mint)}>
                {t.logo ? <img src={t.logo} alt="" width={26} height={26} className="token-logo" /> : <Monogram text={t.symbol || '?'} seed={t.mint} size={26} />}
                <strong>{t.symbol}</strong>
                <span className="muted small">{t.name}</span>
                <span className="muted mono small">{shortId(t.mint)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="muted small">{error}</p>}
      <p className="muted small">Check the mint address. Anyone can create a token with the same name as a real one.</p>
    </div>
  );
}

type SignAndSend = {
  signAndSendTransaction: (input: { account: unknown; chain: string; transaction: Uint8Array }) => Promise<{ signature: Uint8Array }[]>;
};

export default function SwapPage() {
  usePageMeta('Swap · Just Another Explorer', 'Swap one Solana token for another. Your wallet signs; we never hold your funds.');
  const wallets = solanaWallets(useWallets());
  const wallet = wallets.find((w) => w.accounts.length > 0) ?? null;
  const account = wallet?.accounts[0] ?? null;
  const canSign = !!account && account.features.includes('solana:signAndSendTransaction');

  const [pay, setPay] = useState<Pick>(SOL);
  const [get, setGet] = useState<Pick>(USD_COIN);
  const [amount, setAmount] = useState('');
  const [slipBps, setSlipBps] = useState(100);
  const [picker, setPicker] = useState<'in' | 'out' | null>(null);
  const [quote, setQuote] = useState<{ key: string; data: SwapQuote } | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [signature, setSignature] = useState('');
  const [balance, setBalance] = useState<{ sol: string; holdings: Record<string, string> } | null>(null);
  const [balTick, setBalTick] = useState(0);
  const [fee, setFee] = useState<SwapFee | null>(null);

  // estimated network fee for this pair, refreshed when either token changes
  useEffect(() => {
    let live = true;
    setFee(null);
    fetchSwapFee(pay.mint, get.mint).then(
      (f) => live && setFee(f),
      () => live && setFee(null),
    );
    return () => {
      live = false;
    };
  }, [pay.mint, get.mint]);

  // the connected wallet's balance of the token being paid, refreshed after a swap
  useEffect(() => {
    if (!account) {
      setBalance(null);
      return;
    }
    let live = true;
    setBalance(null);
    fetchAddress(account.address).then(
      (a) => live && setBalance({ sol: a.sol, holdings: Object.fromEntries(a.holdings.map((h) => [h.mint, h.display])) }),
      () => live && setBalance(null),
    );
    return () => {
      live = false;
    };
  }, [account?.address, balTick]);

  const raw = toRawAmount(amount, pay.decimals);
  const key = raw ? `${pay.mint}|${get.mint}|${raw}|${slipBps}` : '';
  const shown = quote && quote.key === key ? quote.data : null;

  useEffect(() => {
    if (!raw) {
      setQuote(null);
      setQuoting(false);
      setQuoteError('');
      return;
    }
    let live = true;
    setQuoting(true);
    setQuoteError('');
    const timer = setTimeout(() => {
      fetchSwapQuote({ inputMint: pay.mint, outputMint: get.mint, amount: raw, slippageBps: slipBps }).then(
        (q) => {
          if (!live) return;
          setQuote({ key, data: q });
          setQuoting(false);
        },
        (e) => {
          if (!live) return;
          setQuote(null);
          setQuoting(false);
          setQuoteError(e instanceof ApiRequestError && e.code === 'rate-limited' ? 'Too many price requests. Wait a moment and try again.' : 'Could not get a price for this pair.');
        },
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, retry]);

  function change(next: () => void) {
    setSignature('');
    setError('');
    next();
  }

  async function swap() {
    if (!shown || !account) return;
    setPending(true);
    setError('');
    setSignature('');
    try {
      const built = await buildSwap(shown.quoteId, account.address);
      const feature = getWalletAccountFeature(account, 'solana:signAndSendTransaction') as unknown as SignAndSend;
      const out = await feature.signAndSendTransaction({ account, chain: 'solana:mainnet', transaction: base64ToBytes(built.transaction) });
      setSignature(base58(out[0].signature));
      setBalTick((n) => n + 1);
    } catch (e) {
      if (e instanceof ApiRequestError) {
        if (e.code === 'quote-expired') {
          setError('The price moved on. Getting a fresh quote, then press Swap again.');
          setRetry((n) => n + 1);
        } else {
          setError(e.code === 'rate-limited' ? 'Too many requests. Wait a moment and try again.' : 'The swap could not be prepared right now. Try again.');
        }
      } else {
        setError(e instanceof Error && /reject|denied|cancel/i.test(e.message) ? 'You cancelled the request in your wallet.' : 'The wallet did not complete the swap.');
      }
    }
    setPending(false);
  }

  const payBalance = balance ? (pay.mint === WSOL ? balance.sol : balance.holdings[pay.mint] ?? '0') : null;
  const maxAmount = payBalance === null ? null : maxSwapAmount(payBalance, pay.decimals, pay.mint === WSOL);
  const impact = shown ? shown.priceImpactPct * 100 : 0;
  const rate = shown && raw ? `1 ${pay.symbol} ≈ ${fromRawAmount(((BigInt(shown.outAmount) * 10n ** BigInt(pay.decimals)) / BigInt(raw)).toString(), get.decimals)} ${get.symbol}` : '';

  return (
    <PageTransition>
      <p className="label">swap</p>
      <h1>Swap</h1>
      <p className="muted swap-intro">Trade one Solana token for another. Your wallet signs the transaction; we never hold your funds or keys.</p>
      <div className="neu-raised card swap-card">
        {account && (
          <p className="muted small swap-who">
            Wallet <Link to={`/address/${account.address}`} className="mono hl address">{shortId(account.address)}</Link>
          </p>
        )}
        <div className="swap-side">
          <div className="swap-side-head">
            <span className="muted small">You pay</span>
            {account && (
              <span className="muted small swap-balance">
                {payBalance === null ? (
                  'Checking balance…'
                ) : (
                  <>
                    Balance: {Number(payBalance).toLocaleString('en-US', { maximumFractionDigits: 6 })} {pay.symbol}{' '}
                    <button type="button" className="swap-max" disabled={maxAmount === null} onClick={() => change(() => setAmount(maxAmount ?? ''))}>
                      Max
                    </button>
                  </>
                )}
              </span>
            )}
          </div>
          <div className="swap-row">
            <input
              className="swap-amount"
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              aria-label="Amount you pay"
              value={amount}
              onChange={(e) => change(() => setAmount(e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')))}
            />
            <button type="button" className="neu-raised neu-press button swap-token" onClick={() => setPicker(picker === 'in' ? null : 'in')} aria-label="Choose the token you pay">
              <TokenIcon token={pay} />
              <strong>{pay.symbol}</strong>
              <span aria-hidden="true">▾</span>
            </button>
          </div>
          {picker === 'in' && (
            <TokenPicker
              onPick={(t) => {
                change(() => {
                  setPay(t);
                  setAmount('');
                  if (t.mint === get.mint) setGet(pay);
                });
                setPicker(null);
              }}
              onClose={() => setPicker(null)}
            />
          )}
        </div>

        <div className="swap-mid">
          <button
            type="button"
            className="neu-raised neu-press button swap-flip"
            aria-label="Swap the two tokens"
            onClick={() =>
              change(() => {
                setPay(get);
                setGet(pay);
                setAmount('');
              })
            }
          >
            ⇅
          </button>
        </div>

        <div className="swap-side">
          <div className="swap-side-head">
            <span className="muted small">You receive</span>
            {quoting && <span className="muted small">Getting price…</span>}
          </div>
          <div className="swap-row">
            <span className="swap-amount swap-out" aria-live="polite">
              {shown ? fromRawAmount(shown.outAmount, get.decimals) : '0.00'}
            </span>
            <button type="button" className="neu-raised neu-press button swap-token" onClick={() => setPicker(picker === 'out' ? null : 'out')} aria-label="Choose the token you receive">
              <TokenIcon token={get} />
              <strong>{get.symbol}</strong>
              <span aria-hidden="true">▾</span>
            </button>
          </div>
          {shown && <p className="muted small swap-min">Minimum after slippage: {fromRawAmount(shown.minOut, get.decimals)} {get.symbol}</p>}
          {picker === 'out' && (
            <TokenPicker
              onPick={(t) => {
                change(() => {
                  setGet(t);
                  if (t.mint === pay.mint) setPay(get);
                });
                setPicker(null);
              }}
              onClose={() => setPicker(null)}
            />
          )}
        </div>

        {!pay.known || !get.known ? (
          <p className="swap-warn">One of these tokens is not on the verified list. Anyone can create a token with any name. Check the mint address before swapping.</p>
        ) : null}
        {!raw && amount !== '' && <p className="muted small">Enter a valid amount, with no more than {pay.decimals} decimal places.</p>}
        {quoteError && <p className="swap-warn">{quoteError}</p>}
        {shown && quote?.key === key && (
          <motion.dl className="swap-quote" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
            <div>
              <dt>Rate</dt>
              <dd>{rate}</dd>
            </div>
            <div>
              <dt>Price impact</dt>
              <dd className={impact >= 1 ? 'impact' : undefined}>{impact < 0.01 ? '< 0.01' : impact.toFixed(2)}%</dd>
            </div>
            <div>
              <dt>Max slippage</dt>
              <dd>{slipBps / 100}%</dd>
            </div>
            {shown.routes.length > 0 && (
              <div>
                <dt>Route</dt>
                <dd>{shown.routes.map((r) => `${r.label} ${r.percent}%`).join(' · ')}</dd>
              </div>
            )}
            {fee && (
              <div>
                <dt>Network fee (est.)</dt>
                <dd>
                  {(fee.lamports.medium / 1e9).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')} SOL
                  {fee.usd.medium !== null && ` ≈ ${fee.usd.medium < 0.01 ? '<$0.01' : formatUsd(fee.usd.medium)}`}
                </dd>
              </div>
            )}
          </motion.dl>
        )}
        {impact >= 1 && <p className="swap-warn">Big price impact: this trade would move the price about {impact.toFixed(1)}%. You may get much less than expected.</p>}

        <div className="swap-slippage" role="group" aria-label="Maximum slippage">
          <span className="muted small">Max slippage</span>
          {SLIPS.map((b) => (
            <button
              key={b}
              type="button"
              className={b === slipBps ? 'range-btn active' : 'range-btn'}
              aria-pressed={b === slipBps}
              onClick={() => change(() => setSlipBps(b))}
            >
              {b / 100}%
            </button>
          ))}
        </div>

        {!account ? (
          <div className="swap-connect">
            <p className="muted small">Connect a wallet to swap.</p>
            <WalletButton />
          </div>
        ) : !canSign ? (
          <p className="swap-warn">This wallet does not offer signing to sites here. Try a wallet such as Phantom, Solflare or Backpack.</p>
        ) : (
          <button type="button" className="neu-raised neu-press button primary swap-submit" disabled={pending || !shown} onClick={swap}>
            {pending ? 'Check your wallet…' : shown ? `Swap ${amount} ${pay.symbol} for ${get.symbol}` : quoting ? 'Getting price…' : 'Swap'}
          </button>
        )}
        {error && <p className="swap-warn">{error}</p>}
        {signature && (
          <p className="swap-success" role="status">
            Sent to your wallet. <Link to={`/tx/${signature}`}>Open the transaction</Link> to watch it confirm.
          </p>
        )}
        <p className="muted small swap-foot">Quotes come from several exchanges at once and can change until your wallet signs. Check the minimum received and the price impact before you confirm.</p>
      </div>
      {!shown && raw && quoting && <Skeleton lines={2} />}
      <p className="swap-fee-note">Just Another Explorer charges 0% fees on swaps.</p>
    </PageTransition>
  );
}
