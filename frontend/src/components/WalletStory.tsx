import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchStory, type StoryMove, type StoryResponse } from '../lib/api';
import { formatUsd, shortId, timeAgo } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import ErrorPanel from './ErrorPanel';
import Skeleton from './Skeleton';

function Move({ label, move }: { label: string; move: StoryMove | null }) {
  if (!move) return null;
  return (
    <li>
      <span className="muted small">{label}</span>
      <strong>
        {Number(move.amount).toLocaleString('en-US', { maximumFractionDigits: 6 })} {move.symbol}
      </strong>
      <span className="muted small">
        {move.usd !== null && `≈ ${formatUsd(move.usd)} · `}
        <Link to={`/tx/${move.signature}`}>see that transaction</Link>
      </span>
    </li>
  );
}

function Story({ data }: { data: StoryResponse }) {
  if (data.tx_count === 0) {
    return <p className="muted">This wallet has made no transactions yet, so its story is just beginning.</p>;
  }
  const date = (t: number) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const days = data.since === null ? null : Math.max(1, Math.floor((Date.now() / 1000 - data.since) / 86400));
  const perDay = days ? data.tx_count / days : null;
  return (
    <>
      <h3 className="label">All time</h3>
      <ul className="story-facts">
        {data.since !== null && (
          <li>
            <span className="muted small">Active since</span>
            <strong>{data.complete ? date(data.since) : `at least ${date(data.since)}`}</strong>
            <span className="muted small">{days!.toLocaleString('en-US')} days</span>
          </li>
        )}
        {data.funder && (
          <li>
            <span className="muted small">First funded by</span>
            <strong>
              <Link to={`/address/${data.funder.address}`}>{data.funder.name || shortId(data.funder.address)}</Link>
            </strong>
            <span className="muted small">{Number(data.funder.sol).toLocaleString('en-US', { maximumFractionDigits: 4 })} SOL in its first transaction</span>
          </li>
        )}
        <li>
          <span className="muted small">Transactions</span>
          <strong>
            {data.tx_count.toLocaleString('en-US')}
            {data.complete ? '' : '+'}
          </strong>
          <span className="muted small">
            {data.failed > 0 ? `${data.failed.toLocaleString('en-US')} failed (${data.failed_pct}%)` : 'none failed'}
          </span>
        </li>
        {perDay !== null && (
          <li>
            <span className="muted small">Average</span>
            <strong>{perDay.toLocaleString('en-US', { maximumFractionDigits: 1 })} a day</strong>
            <span className="muted small">over its whole life</span>
          </li>
        )}
        <li>
          <span className="muted small">Active days</span>
          <strong>{data.active_days.toLocaleString('en-US')}</strong>
          {data.busiest && <span className="muted small">busiest: {date(Date.parse(`${data.busiest.date}T00:00:00Z`) / 1000)}, {data.busiest.count.toLocaleString('en-US')} transactions</span>}
        </li>
        {data.last !== null && (
          <li>
            <span className="muted small">Last active</span>
            <strong>{timeAgo(data.last)}</strong>
            <span className="muted small">{date(data.last)}</span>
          </li>
        )}
      </ul>
      {(data.first_signature || data.last_signature) && (
        <p className="muted small story-links">
          {data.first_signature && (
            <>
              First transaction <Link to={`/tx/${data.first_signature}`}>{shortId(data.first_signature)}</Link>
            </>
          )}
          {data.first_signature && data.last_signature && ' · '}
          {data.last_signature && (
            <>
              Latest <Link to={`/tx/${data.last_signature}`}>{shortId(data.last_signature)}</Link>
            </>
          )}
        </p>
      )}

      <h3 className="label">In its newest {data.sampled} transactions</h3>
      <ul className="story-facts">
        <li>
          <span className="muted small">Fees paid</span>
          <strong>{data.fees_sol} SOL</strong>
          <span className="muted small">{data.fees_sol === '0' ? 'it paid no fees in these' : data.fees_usd !== null ? `≈ ${formatUsd(data.fees_usd)} at today’s price` : 'when it paid the fee'}</span>
        </li>
        <li>
          <span className="muted small">Swaps</span>
          <strong>{data.swaps}</strong>
          <span className="muted small">traded in and out</span>
        </li>
        <li>
          <span className="muted small">Tokens traded</span>
          <strong>{data.tokens_traded}</strong>
          <span className="muted small">different verified tokens moved</span>
        </li>
        {data.top_program && (
          <li>
            <span className="muted small">Most used app</span>
            <strong>{data.top_program}</strong>
            <span className="muted small">most called program</span>
          </li>
        )}
        <Move label="Biggest received" move={data.biggest} />
        <Move label="Biggest sent" move={data.biggest_out} />
      </ul>
      <p className="muted small">
        “All time” comes from its full transaction list{data.complete ? '' : ' (up to the first 10,000)'}. The second row is only from its newest {data.sampled} transactions.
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
      <Skeleton lines={4} />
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
          <p className="muted small">How old this wallet is, how much it has done, its busiest day, fees, swaps and biggest moves.</p>
          <button type="button" className="neu-raised neu-press button" onClick={() => setOpen(address)}>
            Tell me its story
          </button>
        </>
      )}
    </section>
  );
}
