import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchStory, type StoryResponse } from '../lib/api';
import { formatUsd } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import ErrorPanel from './ErrorPanel';
import Skeleton from './Skeleton';

function Story({ data }: { data: StoryResponse }) {
  const days = data.since === null ? null : Math.max(0, Math.floor(Date.now() / 1000 - data.since) / 86400);
  const date = data.since === null ? null : new Date(data.since * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  if (data.tx_count === 0) {
    return <p className="muted">This wallet has made no transactions yet, so its story is just beginning.</p>;
  }
  return (
    <>
      <ul className="story-facts">
        {date && (
          <li>
            <span className="muted small">Active since</span>
            <strong>{data.complete ? date : `at least ${date}`}</strong>
            <span className="muted small">{data.complete ? `${Math.round(days!)} days` : `${Math.round(days!)} days and counting`}</span>
          </li>
        )}
        <li>
          <span className="muted small">Transactions</span>
          <strong>
            {data.tx_count.toLocaleString('en-US')}
            {data.complete ? '' : '+'}
          </strong>
          <span className="muted small">
            {data.complete ? `${data.failed.toLocaleString('en-US')} failed` : `first ${data.tx_count.toLocaleString('en-US')} read, ${data.failed} failed`}
          </span>
        </li>
        {data.biggest && (
          <li>
            <span className="muted small">Biggest recent receipt</span>
            <strong>
              {Number(data.biggest.amount).toLocaleString('en-US', { maximumFractionDigits: 6 })} {data.biggest.symbol}
            </strong>
            <span className="muted small">
              {data.biggest.usd !== null && `≈ ${formatUsd(data.biggest.usd)} · `}
              <Link to={`/tx/${data.biggest.signature}`}>see that transaction</Link>
            </span>
          </li>
        )}
      </ul>
      <p className="muted small">
        Age and transaction count come from its full transaction list{data.biggest ? `; the biggest receipt is from its newest ${data.sampled} transactions` : ''}.
      </p>
    </>
  );
}

function Loaded({ address }: { address: string }) {
  const { data, error, reload } = useFetch(() => fetchStory(address), [address]);
  if (error) return <ErrorPanel error={error} onRetry={reload} />;
  return data ? (
    <Story data={data} />
  ) : (
    <>
      <p className="muted small" role="status">
        Reading its full history. This can take a few seconds.
      </p>
      <Skeleton lines={3} />
    </>
  );
}

export default function WalletStory({ address }: { address: string }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="neu-raised card wallet-story" aria-labelledby="wallet-story-heading">
      <h2 id="wallet-story-heading" className="label">
        Wallet story
      </h2>
      {open === address ? (
        <Loaded address={address} />
      ) : (
        <>
          <p className="muted small">How old this wallet is, how much it has done, and its biggest recent receipt.</p>
          <button type="button" className="neu-raised neu-press button" onClick={() => setOpen(address)}>
            Tell me its story
          </button>
        </>
      )}
    </section>
  );
}
