import { motion } from 'motion/react';
import { Link, useLocation, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import Fields from '../components/Fields';
import Monogram from '../components/Monogram';
import MoneyFlow from '../components/MoneyFlow';
import PageTransition from '../components/PageTransition';
import ShareButton from '../components/ShareButton';
import SentenceCard from '../components/SentenceCard';
import Skeleton from '../components/Skeleton';
import TokenBadge from '../components/TokenBadge';
import TxStory from '../components/TxStory';
import ValuePanels from '../components/ValuePanels';
import { fetchTx, type TxResponse } from '../lib/api';
import { formatUsd, shortId, utcTime } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import { item, stagger } from '../lib/stagger';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

const signed = (move: { amount: string; direction: 'in' | 'out' }) =>
  `${move.direction === 'out' ? '−' : '+'}${move.amount}`;

const WSOL = 'So11111111111111111111111111111111111111112';
const solAmount = (lamports: number) => (lamports / 1e9).toLocaleString('en-US', { maximumFractionDigits: 9 });
const tinyUsd = (value: number | null) => (value === null ? '' : value < 0.01 ? ` ($${value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')})` : ` (${formatUsd(value)})`);

function sentenceContext(tx: TxResponse) {
  const tokens: Record<string, string> = { SOL: WSOL };
  for (const { token } of tx.token_moves) {
    if (token.known && token.symbol && !tokens[token.symbol]) tokens[token.symbol] = token.mint;
  }
  const addresses = [
    ...tx.accounts,
    ...tx.signers,
    ...tx.sol_moves.map((m) => m.account),
    ...tx.token_moves.flatMap((m) => [m.owner, m.mint]),
  ].filter(Boolean);
  return { addresses, names: tx.names, tokens, prices: tx.prices };
}

function Facts({ raw }: { raw: TxResponse }) {
  // replies saved before the tick list existed have neither field
  const tx = { ...raw, gist: raw.gist ?? '', checks: raw.checks ?? [], story: raw.story ?? [] };
  const names = { ...tx.names, ...useNicknames() };
  const viewed = (useLocation().state as { wallet?: string } | null)?.wallet;
  const named = (address: string) => names[address] ?? shortId(address);
  return (
    <>
      <p className="label">transaction</p>
      <h1 className="row">
        {shortId(tx.id)}
        <ShareButton text={tx.sentence.text || `Solana transaction ${shortId(tx.id)}, explained`} />
        <Link to={`/receipt/${tx.id}`} className="button share-button">
          Receipt
        </Link>
      </h1>
      <SentenceCard sentence={tx.sentence} id={tx.id} kind="tx" context={sentenceContext(tx)} gist={tx.gist} checks={tx.checks} />
      <MoneyFlow flows={tx.flows} names={names} signers={tx.signers} prices={tx.prices} viewed={viewed} />
      <ValuePanels values={tx.values} time={tx.time} />
      <TxStory steps={tx.story} names={names} fee={tx.fee} />
      {tx.net_changes && tx.net_changes.length > 0 && (
        <section className="neu-raised card net-changes" aria-label="Wallet net change">
          <h2 className="label">Wallet net change</h2>
          <ul className="rows">
            {tx.net_changes.map((change) => (
              <li key={change.address} className="row">
                <Link to={`/address/${change.address}`} className="mono hl address">
                  {named(change.address)}
                </Link>
                <span className="amount">
                  {change.sol_delta !== '0' && `${change.sol_delta} SOL`}
                  {change.usd !== null && change.usd !== 0 && (
                    <span className={change.usd > 0 ? 'usd perp-up' : 'usd perp-down'}>
                      {' '}
                      {change.usd > 0 ? '+' : '−'}
                      {formatUsd(Math.abs(change.usd))} with tokens
                    </span>
                  )}
                  {change.sol_delta === '0' && !change.usd && <span className="muted">no change</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="muted small">What each signer's balance changed by in this transaction, valued at the time. Fees are included.</p>
        </section>
      )}
      {tx.fee_check && (
        <section className="neu-raised card fee-check" aria-label="Fee check">
          <h2 className="label">Fee check</h2>
          <p>
            <strong>{solAmount(tx.fee_check.lamports)} SOL</strong>
            {tinyUsd(tx.fee_usd)} — {tx.fee_check.priority_lamports === 0 ? (
              <>the base fee only, with no priority fee.</>
            ) : (
              <>
                base fee {solAmount(tx.fee_check.base_lamports)} SOL plus a priority fee of {solAmount(tx.fee_check.priority_lamports)} SOL
                {tinyUsd(tx.fee_check.priority_usd)} ({tx.fee_check.priority_pct}% of the fee).
              </>
            )}
          </p>
          {tx.fee_check.typical && (
            <p className="muted small">
              A typical swap right now pays a total of low {solAmount(tx.fee_check.typical.lamports.low)} SOL · medium{' '}
              {solAmount(tx.fee_check.typical.lamports.medium)} SOL · high {solAmount(tx.fee_check.typical.lamports.high)} SOL
              {tx.fee_check.typical.usd.medium !== null && ` (${tinyUsd(tx.fee_check.typical.usd.medium).trim().replace(/[()]/g, '')} at medium)`}, including the base fee on{' '}
              {tx.fee_check.typical.cu.toLocaleString('en-US')} compute units.
            </p>
          )}
        </section>
      )}

      <h2 className="label">Details</h2>
      <Fields
        fields={[
          ['Fee', `${tx.fee} SOL${tx.fee_usd !== null ? ` (${formatUsd(tx.fee_usd)})` : ''}`],
          tx.compute_units !== null && ['Compute units', tx.compute_units.toLocaleString('en-US')],
          ['Slot', tx.slot],
          tx.time !== null && ['Time', utcTime(tx.time)],
          ['Outcome', tx.success ? 'confirmed' : `failed: ${tx.error}`],
          ...(tx.fee_payer
            ? [['Paid by', <Link key="payer" to={`/address/${tx.fee_payer}`} className="mono hl address">{named(tx.fee_payer)}</Link>] as [string, React.ReactNode]]
            : []),
          [
            'Signed by',
            <ul>
              {tx.signers.map((signer) => (
                <li key={signer} className="row">
                  <img src="/explorer/assets/logos/wallet.svg" alt="" width={20} height={20} />
                  <Link to={`/address/${signer}`} className="mono hl address">
                    {named(signer)}
                  </Link>
                  {signer === tx.fee_payer && <span className="muted small">also paid the fee</span>}
                </li>
              ))}
            </ul>,
          ],
        ]}
      />

      <h2 className="label">Instructions</h2>
      <motion.ul className="neu-raised card rows" {...stagger}>
        {tx.instructions.map((instruction, i) => (
          <motion.li key={i} className="row" variants={item}>
            {instruction.logo ? (
              <img src={instruction.logo} alt="" width={28} height={28} />
            ) : (
              <Monogram text={instruction.program} />
            )}
            <strong>{instruction.program}</strong>
            <span className="muted mono">{instruction.type || shortId(instruction.data)}</span>
          </motion.li>
        ))}
      </motion.ul>

      {tx.sol_moves.length + tx.token_moves.length > 0 && (
        <>
          <h2 className="label">Movements</h2>
          <motion.ul className="neu-raised card rows" {...stagger}>
            {tx.sol_moves.map((move, i) => (
              <motion.li key={`sol-${i}`} className="row" variants={item}>
                <img src="/explorer/assets/logos/sol.svg" alt="" width={20} height={20} />
                <Link to={`/address/${move.account}`} className="mono hl address">
                  {named(move.account)}
                </Link>
                <span className="amount">
                  {signed(move)} SOL
                  {move.usd !== null && <span className="usd"> ≈ {formatUsd(move.usd)}</span>}
                </span>
              </motion.li>
            ))}
            {tx.token_moves.map((move, i) => (
              <motion.li key={`token-${i}`} className="row" variants={item}>
                <TokenBadge token={move.token} />
                {move.owner && (
                  <Link to={`/address/${move.owner}`} className="small hl address">
                    {named(move.owner)}
                  </Link>
                )}
                <span className="amount">
                  {signed(move)} {(move.token.known && move.token.symbol) || 'tokens'}
                  {move.usd !== null && <span className="usd"> ≈ {formatUsd(move.usd)}</span>}
                </span>
              </motion.li>
            ))}
          </motion.ul>
        </>
      )}

      {tx.accounts.length > 0 && (
        <details className="neu-inset card">
          <summary>Accounts ({tx.accounts.length})</summary>
          <ul className="rows accounts-list">
            {tx.accounts.map((account) => (
              <li key={account} className="row">
                <Link to={`/address/${account}`} className="mono hl address">{named(account)}</Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      {tx.log_tail.length > 0 && (
        <details className="neu-inset card">
          <summary>Log tail</summary>
          <pre className="mono">{tx.log_tail.join('\n')}</pre>
        </details>
      )}

      <section className="neu-raised card share-card" aria-labelledby="share-card-heading">
        <h2 id="share-card-heading" className="label">
          Shareable card
        </h2>
        <img src={`/explorer/og/tx/${tx.id}.png`} alt={`Share card for transaction ${shortId(tx.id)}`} loading="lazy" />
        <a className="button" href={`/explorer/og/tx/${tx.id}.png`} download={`just-another-explorer-tx-${shortId(tx.id)}.png`}>
          Download image
        </a>
      </section>
    </>
  );
}

export default function TxPage() {
  const { id = '' } = useParams();
  const { data, error, reload } = useFetch(() => fetchTx(id), [id]);
  usePageMeta(
    data ? `Transaction ${shortId(data.id)} · Just Another Explorer` : 'Transaction · Just Another Explorer',
    data?.sentence.text !== '' && data?.sentence.text ? data.sentence.text : undefined,
  );

  return (
    <PageTransition>
      {data ? <Facts raw={data} /> : error ? <ErrorPanel error={error} onRetry={reload} /> : <Skeleton lines={5} />}
    </PageTransition>
  );
}
