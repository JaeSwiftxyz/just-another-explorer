import { Link, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import Fields from '../components/Fields';
import PageTransition from '../components/PageTransition';
import SentenceCard from '../components/SentenceCard';
import Skeleton from '../components/Skeleton';
import { fetchBlock, type BlockResponse } from '../lib/api';
import { shortId, utcTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

function Facts({ block }: { block: BlockResponse }) {
  if (!block.ok) {
    return (
      <div className="neu-raised panel">
        <p>That slot was skipped on Solana, so there is no block for it. Try the next slot.</p>
      </div>
    );
  }
  return (
    <>
      <p className="label">block</p>
      <h1>{block.slot}</h1>
      <SentenceCard sentence={block.sentence} id={block.id} kind="block" />

      <h2 className="label">Details</h2>
      <Fields
        fields={[
          ['Slot', block.slot],
          ['Height', block.height],
          block.time !== null && ['Time', utcTime(block.time)],
          ['Transactions', block.tx_count],
          ['Rewards', `${block.rewards} SOL`],
          ['Blockhash', <span className="mono">{shortId(block.hash)}</span>],
          ['Parent slot', <Link to={`/block/${block.parent}`}>{block.parent}</Link>],
        ]}
      />
      <div className="block-links">
        <Link to={`/block/${block.prev_slot}`} className="button">← Block {block.prev_slot}</Link>
        <Link to={`/block/${block.next_slot}`} className="button">Block {block.next_slot} →</Link>
      </div>
      {block.signatures.length > 0 && (
        <>
          <h2 className="label">Transactions in this block</h2>
          <ul className="neu-raised card rows">
            {block.signatures.map((sig) => (
              <li key={sig} className="row">
                <Link to={`/tx/${sig}`} className="mono">{shortId(sig)}</Link>
              </li>
            ))}
          </ul>
          {block.tx_count > block.signatures.length && (
            <p className="muted small">Showing first {block.signatures.length} of {block.tx_count}.</p>
          )}
        </>
      )}
    </>
  );
}

export default function BlockPage() {
  const { slot = '' } = useParams();
  const { data, error, reload } = useFetch(() => fetchBlock(slot), [slot]);
  usePageMeta(
    data && data.ok ? `Block #${data.slot} · Just Another Explorer` : 'Block · Just Another Explorer',
    data && data.ok ? `${data.tx_count} transactions · ${data.rewards} SOL rewards.` : undefined,
  );

  return (
    <PageTransition>
      {data ? <Facts block={data} /> : error ? <ErrorPanel error={error} onRetry={reload} /> : <Skeleton lines={5} />}
    </PageTransition>
  );
}
