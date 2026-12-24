import { motion } from 'motion/react';
import { Link, useParams } from 'react-router-dom';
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
  const named = (address: string) => names[address] ?? shortId(address);
  return (
    <>
      <p className="label">transaction</p>
      <h1 className="row">
        {shortId(tx.id)}
        <ShareButton text={tx.sentence.text || `Solana transaction ${shortId(tx.id)}, explained`} />
      </h1>
      <SentenceCard sentence={tx.sentence} id={tx.id} kind="tx" context={sentenceContext(tx)} gist={tx.gist} checks={tx.checks} />
      <ValuePanels values={tx.values} time={tx.time} />
      <TxStory steps={tx.story} names={names} fee={tx.fee} />
      <MoneyFlow flows={tx.flows} names={names} signers={tx.signers} />

      <h2 className="label">Details</h2>
      <Fields
        fields={[
          ['Fee', `${tx.fee} SOL${tx.fee_usd !== null ? ` (${formatUsd(tx.fee_usd)})` : ''}`],
          tx.compute_units !== null && ['Compute units', tx.compute_units.toLocaleString('en-US')],
          ['Slot', tx.slot],
          tx.time !== null && ['Time', utcTime(tx.time)],
          ['Outcome', tx.success ? 'confirmed' : `failed: ${tx.error}`],
          [
            'Signers',
            <ul>
              {tx.signers.map((signer) => (
                <li key={signer} className="row">
                  <img src="/explorer/assets/logos/wallet.svg" alt="" width={20} height={20} />
                  <Link to={`/address/${signer}`} className="mono hl address">
                    {named(signer)}
                  </Link>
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
    </>
  );
}

export default function TxPage() {
  const { id = '' } = useParams();
  const { data, error, reload } = useFetch(() => fetchTx(id), [id]);
  usePageMeta(
    data ? `Transaction ${shortId(data.id)} · Swift Explorer` : 'Transaction · Swift Explorer',
    data?.sentence.text !== '' && data?.sentence.text ? data.sentence.text : undefined,
  );

  return (
    <PageTransition>
      {data ? <Facts raw={data} /> : error ? <ErrorPanel error={error} onRetry={reload} /> : <Skeleton lines={5} />}
    </PageTransition>
  );
}
