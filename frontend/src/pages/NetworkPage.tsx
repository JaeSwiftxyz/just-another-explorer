import { motion } from 'motion/react';
import { useEffect } from 'react';
import ErrorPanel from '../components/ErrorPanel';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import StatCard from '../components/StatCard';
import TpsChart from '../components/TpsChart';
import ValidatorGlobe from '../components/ValidatorGlobe';
import ValidatorTable from '../components/ValidatorTable';
import { fetchNetwork, fetchValidators, type NetworkResponse, type ValidatorsResponse } from '../lib/api';
import { duration, formatCompact, formatUsd, pct } from '../lib/format';
import { item, stagger } from '../lib/stagger';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

const POLL_MS = 15_000;

function Stats({ network }: { network: NetworkResponse }) {
  const change = network.sol_price === null ? null : network.sol_change_24h;
  const cards = [
    { label: 'Slot', value: network.slot.toLocaleString('en-US') },
    { label: 'Epoch', value: String(network.epoch), sub: network.epoch_ends_in === null ? `${network.epoch_progress}%` : `${network.epoch_progress}% · ends in ${duration(network.epoch_ends_in)}`, progress: network.epoch_progress },
    { label: 'TPS', value: network.tps?.toLocaleString('en-US') ?? '—' },
    { label: 'Supply', value: network.supply === null ? '—' : `${formatCompact(Number(network.supply))} SOL` },
    {
      label: 'SOL price',
      value: formatUsd(network.sol_price),
      sub: network.sol_price === null ? undefined : change != null ? `${pct(change)} vs 24h` : undefined,
      tone: change ? (change > 0 ? ('up' as const) : ('down' as const)) : undefined,
    },
  ];
  return (
    <motion.div className="stats" {...stagger}>
      {cards.map((card) => (
        <motion.div key={card.label} variants={item}>
          <StatCard {...card} />
        </motion.div>
      ))}
    </motion.div>
  );
}

function Validators({ data }: { data: ValidatorsResponse }) {
  return (
    <>
      <p className="muted">
        {data.total} validators · {formatCompact(Number(data.total_stake))} SOL staked
      </p>
      {data.halt_count !== null && (
        <p className="neu-raised card">
          <strong>{data.halt_count} validators</strong> together hold over a third of all stake. If they all stopped, so would
          Solana. Higher is better.
        </p>
      )}
      <ValidatorGlobe validators={data.validators} />
      <ValidatorTable validators={data.validators} />
    </>
  );
}

export default function NetworkPage() {
  usePageMeta('Network · Swift Explorer', 'Solana network stats, epoch progress and top validators.');
  const network = useFetch(fetchNetwork, []);
  const validators = useFetch(fetchValidators, []);
  const { loading, reload } = network;

  // the next poll is timed from the last answer, so a slow node never stacks requests
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(reload, POLL_MS);
    return () => clearTimeout(timer);
  }, [loading, reload]);

  return (
    <PageTransition>
      <h1>Network</h1>
      <section className="block" aria-label="Live network">
        {network.data ? (
          <>
            <Stats network={network.data} />
            <TpsChart points={network.data.tps_history} />
          </>
        ) : network.error ? (
          <ErrorPanel error={network.error} onRetry={reload} />
        ) : (
          <Skeleton lines={3} />
        )}
        {network.data && network.error && (
          <p className="muted small" role="status">
            Live data unavailable — retrying
          </p>
        )}
      </section>
      <section aria-labelledby="validators-heading">
        <h2 id="validators-heading">Validators</h2>
        {validators.data ? (
          <Validators data={validators.data} />
        ) : validators.error ? (
          <ErrorPanel error={validators.error} onRetry={validators.reload} />
        ) : (
          <Skeleton lines={6} />
        )}
      </section>
    </PageTransition>
  );
}
