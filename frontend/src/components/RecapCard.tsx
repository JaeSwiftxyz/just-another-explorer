import { motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchRecap, type RecapResponse } from '../lib/api';
import { formatUsd, shortId } from '../lib/format';
import { applyNicknames, useNicknames } from '../lib/nicknames';
import { downloadRecap } from '../lib/recapImage';
import { shareUrl } from '../lib/share';
import { item, stagger } from '../lib/stagger';
import { useFetch } from '../lib/useFetch';
import Connections from './Connections';
import CountUp from './CountUp';
import ErrorPanel from './ErrorPanel';
import Skeleton from './Skeleton';

function Recap({ data, address }: { data: RecapResponse; address: string }) {
  const nicknames = useNicknames();
  const count = `${data.tx_count.toLocaleString('en-US')}${data.more ? '+' : ''}`;
  const tiles: [string, string][] = [
    ['Transactions', count],
    ['Active days', `${data.days_active} of 30`],
    ['Swaps', String(data.swaps)],
    ['Fees paid', `${data.fees_sol} SOL`],
    ['Failed', String(data.failed)],
    ['Most used', data.top_program ?? '—'],
  ];
  const share = `My last 30 days on Solana: ${count} transactions, active ${data.days_active} days.`;
  return (
    <>
      <motion.ul className="recap-grid" {...stagger}>
        {tiles.map(([label, value]) => (
          <motion.li key={label} className="neu-inset" variants={item}>
            <span className="muted small">{label}</span>
            <strong>{label === 'Most used' ? value : <CountUp value={value} />}</strong>
          </motion.li>
        ))}
      </motion.ul>
      {data.biggest && (
        <p>
          Biggest move: <Link to={`/tx/${data.biggest.signature}`}>{applyNicknames(data.biggest.summary, nicknames)}</Link> ({formatUsd(data.biggest.usd)} at today’s price)
        </p>
      )}
      {data.sampled < data.tx_count && (
        <p className="muted small">
          Swaps, fees, most used, biggest move and connections come from the newest {data.sampled} transactions only.
        </p>
      )}
      <button type="button" className="neu-raised neu-press button" onClick={() => downloadRecap('My last 30 days on Solana', shortId(address), tiles)}>
        Download image
      </button>{' '}
      <a className="button share-button" href={shareUrl(share, window.location.origin + window.location.pathname)} target="_blank" rel="noopener noreferrer">
        Share on X
      </a>
      <Connections peers={data.connections ?? []} />
    </>
  );
}

function Loaded({ address }: { address: string }) {
  const { data, error, reload } = useFetch(() => fetchRecap(address), [address]);
  if (error) return <ErrorPanel error={error} onRetry={reload} />;
  return data ? (
    <Recap data={data} address={address} />
  ) : (
    <>
      <p className="muted small" role="status">
        Reading the last 30 days. This can take 20 seconds.
      </p>
      <Skeleton lines={4} />
    </>
  );
}

export default function RecapCard({ address }: { address: string }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="neu-raised card recap" aria-labelledby="recap-heading">
      <h2 id="recap-heading" className="label">
        30-day recap{open === address ? ` · ${shortId(address)}` : ''}
      </h2>
      {open === address ? (
        <Loaded address={address} />
      ) : (
        <button type="button" className="neu-raised neu-press button" onClick={() => setOpen(address)}>
          Make the recap and connections
        </button>
      )}
    </section>
  );
}
