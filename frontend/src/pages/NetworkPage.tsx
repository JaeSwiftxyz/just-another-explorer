import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import BlockTicker from '../components/home/BlockTicker';
import ErrorPanel from '../components/ErrorPanel';
import PageTransition from '../components/PageTransition';
import PriceChart from '../components/PriceChart';
import Skeleton from '../components/Skeleton';
import StatCard from '../components/StatCard';
import TpsChart from '../components/TpsChart';
import ValidatorGlobe from '../components/ValidatorGlobe';
import ValidatorTable from '../components/ValidatorTable';
import {
  fetchLeaders,
  fetchNetwork,
  fetchValidators,
  type NetworkResponse,
  type ValidatorsResponse,
} from '../lib/api';
import { duration, formatCompact, formatUsd, pct, shortId, utcTime } from '../lib/format';
import { item, stagger } from '../lib/stagger';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

const POLL_MS = 15_000;
const SOL_MINT = 'So11111111111111111111111111111111111111112';
const CLIENT_COLORS: Record<string, string> = {
  Agave: 'var(--accent)',
  Jito: '#f59e0b',
  Firedancer: '#8b5cf6',
  Other: 'var(--muted)',
  Unknown: 'var(--line)',
};

function useCountdown(seconds: number | null) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    if (seconds === null) return;
    const started = Date.now();
    const timer = window.setInterval(() => setLeft(Math.max(0, seconds - Math.floor((Date.now() - started) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);
  return left;
}

function Stats({ network }: { network: NetworkResponse }) {
  const change = network.sol_price === null ? null : network.sol_change_24h;
  const left = useCountdown(network.epoch_ends_in);
  const cards = [
    { label: 'Slot', value: network.slot.toLocaleString('en-US') },
    {
      label: 'Epoch',
      value: String(network.epoch),
      sub: left === null ? `${network.epoch_progress}%` : `${network.epoch_progress}% · ends in ${duration(left)}`,
      progress: network.epoch_progress,
    },
    { label: 'TPS', value: network.tps?.toLocaleString('en-US') ?? '—' },
    { label: 'Block time', value: network.slot_time_s === null ? '—' : `${network.slot_time_s}s` },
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

function Health({ network }: { network: NetworkResponse }) {
  const tpsOk = network.tps !== null && (network.tps_avg === null || network.tps >= network.tps_avg * 0.6);
  const slotsOk = (network.skipped_pct ?? 0) < 20;
  const healthy = tpsOk && slotsOk;
  const fees = network.fees;
  return (
    <section className={`neu-raised card health-strip ${healthy ? 'good' : 'warn'}`} aria-label="Network health right now">
      <p>
        <span className={`health-dot ${healthy ? 'ok' : 'warn'}`} aria-hidden="true" />
        <strong>{healthy ? 'Solana is running normally.' : 'Solana is slow right now.'}</strong>{' '}
        {network.last_block_age_s !== null && `Last block ${network.last_block_age_s}s ago. `}
        {network.slot_time_s !== null && `Blocks arrive every ${network.slot_time_s}s. `}
        {network.tps !== null && network.tps_avg !== null && `${network.tps.toLocaleString('en-US')} TPS against a ${network.tps_avg.toLocaleString('en-US')} average.`}
      </p>
      {fees && (
        <p className="muted small">
          Typical swap fee right now:{' '}
          {(['low', 'medium', 'high'] as const)
            .map((tier) => `${tier} ${(fees.lamports[tier] / 1e9).toLocaleString('en-US', { maximumFractionDigits: 9 })} SOL`)
            .join(' · ')}{' '}
          (priority fee on {fees.cu.toLocaleString('en-US')} compute units, plus the base fee).
        </p>
      )}
    </section>
  );
}

function SlotHealth({ network }: { network: NetworkResponse }) {
  const bars = network.slot_history.slice(-20);
  if (network.slot_time_s === null && network.skipped_pct === null) return null;
  return (
    <section className="neu-raised card slot-health" aria-label="Slot health">
      <h2 className="label">Slot health</h2>
      <ul className="story-facts">
        <li>
          <span className="muted small">Block time</span>
          <strong>{network.slot_time_s === null ? '—' : `${network.slot_time_s}s`}</strong>
          <span className="muted small">average over the recent samples</span>
        </li>
        <li>
          <span className="muted small">Skipped slots</span>
          <strong>{network.skipped_pct === null ? '—' : `${network.skipped_pct}%`}</strong>
          <span className="muted small">against a 0.2s slot target; under 10% is normal</span>
        </li>
      </ul>
      {bars.length > 1 && (
        <ul className="slot-bars" aria-label="Skipped slot share per minute, oldest first">
          {bars.map((value, i) => (
            <li key={i} data-tip={`${value}% skipped`}>
              <span style={{ animationDelay: `${i * 25}ms`, height: `${Math.max(4, Math.min(100, (value / Math.max(20, ...bars)) * 100))}%` }} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LeaderSchedule() {
  const { data, loading, reload } = useFetch(fetchLeaders, []);
  useEffect(() => {
    if (loading) return;
    const timer = window.setTimeout(() => reload(), 6000);
    return () => window.clearTimeout(timer);
  }, [loading, reload]);
  if (!data || data.leaders.length === 0) return null;
  return (
    <section className="neu-raised card leaders" aria-label="Block producers in line">
      <h2 className="label">Producing blocks now</h2>
      <ol className="leader-list">
        <AnimatePresence initial={false} mode="popLayout">
        {data.leaders.map((leader, i) => (
          // the last slot of a turn never changes, so each row keeps its place in line and moves up
          <motion.li
            key={data.slot + data.leaders.slice(0, i + 1).reduce((n, l) => n + l.slots, 0)}
            layout
            className={i === 0 ? 'now' : undefined}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="leader-rank">{i === 0 ? 'now' : `+${data.leaders.slice(0, i).reduce((n, l) => n + l.slots, 0)}`}</span>
            {leader.logo && <img src={leader.logo} alt="" width={20} height={20} className="token-logo" />}
            {leader.vote ? (
              <Link to={`/validator/${leader.vote}`} className="hl">
                {leader.name || shortId(leader.identity)}
              </Link>
            ) : (
              <span className="mono">{shortId(leader.identity)}</span>
            )}
            <span className="muted small">
              {leader.slots} slot{leader.slots === 1 ? '' : 's'}
            </span>
          </motion.li>
        ))}
        </AnimatePresence>
      </ol>
      <p className="muted small">The next validators scheduled to produce blocks, in order.</p>
    </section>
  );
}

function StakingEconomics({ network, validators }: { network: NetworkResponse; validators: ValidatorsResponse }) {
  const supply = network.supply === null ? null : Number(network.supply);
  const staked = Number(validators.total_stake);
  if (!supply || !staked) return null;
  const stakedPct = (staked / supply) * 100;
  const apr = network.inflation_pct !== null ? network.inflation_pct / (stakedPct / 100) : null;
  return (
    <section className="neu-raised card" aria-label="Staking economics">
      <h2 className="label">Staking economics</h2>
      <ul className="story-facts">
        <li>
          <span className="muted small">Staked</span>
          <strong>{stakedPct.toFixed(1)}%</strong>
          <span className="muted small">{formatCompact(staked)} SOL of {formatCompact(supply)} SOL</span>
        </li>
        <li>
          <span className="muted small">Inflation</span>
          <strong>{network.inflation_pct === null ? '—' : `${network.inflation_pct}%`}</strong>
          <span className="muted small">new SOL per year</span>
        </li>
        <li>
          <span className="muted small">Staking yield</span>
          <strong>{apr === null ? '—' : `~${apr.toFixed(1)}%`}</strong>
          <span className="muted small">before validator commission</span>
        </li>
      </ul>
      <p className="muted small">An estimate from inflation and the share of SOL staked. Your validator takes its commission out first.</p>
    </section>
  );
}

function ClientSplit({ data }: { data: ValidatorsResponse }) {
  const clients = data.clients ?? [];
  const history = (data.client_history ?? []).slice(-12);
  if (clients.length === 0) return null;
  return (
    <section className="neu-raised card" aria-label="Validator clients">
      <h2 className="label">Validator clients</h2>
      <div className="share-bar" aria-hidden="true">
        {clients.map((client, i) => (
          <motion.span
            key={client.name}
            data-tip={`${client.name} ${client.share_pct}%`}
            style={{ background: CLIENT_COLORS[client.name] ?? 'var(--muted)' }}
            initial={{ flexGrow: 0 }}
            whileInView={{ flexGrow: client.share_pct }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
          />
        ))}
      </div>
      {history.length > 1 && (
        <div className="client-bars" aria-label="Stake share by client over time, oldest first">
          {history.map((snap) => (
            <div key={snap.time} className="client-bar" title={utcTime(snap.time)}>
              {Object.entries(snap.shares).map(([name, share]) => (
                <span key={name} style={{ height: `${share}%`, background: CLIENT_COLORS[name] ?? 'var(--muted)' }} />
              ))}
            </div>
          ))}
        </div>
      )}
      <ul className="client-legend">
        {clients.map((client) => (
          <li key={client.name}>
            <i style={{ background: CLIENT_COLORS[client.name] ?? 'var(--muted)' }} aria-hidden="true" />
            {client.name} <strong>{client.share_pct}%</strong>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {history.length > 1
          ? `Hourly snapshots since ${utcTime(history[0].time)}.`
          : 'Share of staked SOL by client. An hourly snapshot is saved, so the history fills in over time.'}
      </p>
    </section>
  );
}

/** The few biggest validators that could stop the chain, drawn against everyone else's stake. */
function HaltBar({ data }: { data: ValidatorsResponse }) {
  if (data.halt_count === null) return null;
  const biggest = [...data.validators].sort((a, b) => b.share_pct - a.share_pct).slice(0, data.halt_count);
  const held = biggest.reduce((sum, v) => sum + v.share_pct, 0);
  return (
    <section className="neu-raised card" aria-label="How spread out the stake is">
      <h2 className="label">Who could stop Solana</h2>
      <p>
        <strong>{data.halt_count} validators</strong> together hold {held.toFixed(1)}% of all stake, more than a third. If they all stopped,
        so would Solana. Higher is better.
      </p>
      <div className="share-bar halt">
        {biggest.map((v, i) => (
          <motion.span
            key={v.vote}
            data-tip={`${v.name || shortId(v.vote)} ${v.share_pct.toFixed(2)}%`}
            initial={{ flexGrow: 0 }}
            whileInView={{ flexGrow: v.share_pct }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: i * 0.03, ease: [0.16, 1, 0.3, 1] }}
          >
            <Link to={`/validator/${v.vote}`} aria-label={`${v.name || shortId(v.vote)}, ${v.share_pct.toFixed(2)}% of stake`} />
          </motion.span>
        ))}
        <span className="everyone" style={{ flexGrow: 100 - held }} data-tip={`Everyone else ${(100 - held).toFixed(1)}%`} />
      </div>
      <p className="muted small">Each block is one validator, sized by its stake. The grey part is the other {(data.total - data.halt_count).toLocaleString('en-US')}.</p>
    </section>
  );
}

function Validators({ data }: { data: ValidatorsResponse }) {
  return (
    <>
      <p className="muted">
        {data.total} validators · {formatCompact(Number(data.total_stake))} SOL staked
      </p>
      <HaltBar data={data} />
      <ClientSplit data={data} />
      <ValidatorGlobe validators={data.validators} />
      <ValidatorTable validators={data.validators} />
    </>
  );
}

export default function NetworkPage() {
  usePageMeta('Network · Just Another Explorer', 'Solana network stats, health, slot time, staking, epoch progress and top validators.');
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
            <Health network={network.data} />
            <Stats network={network.data} />
            <SlotHealth network={network.data} />
            <LeaderSchedule />
            <TpsChart points={network.data.tps_history} />
            <PriceChart mint={SOL_MINT} />
            <BlockTicker />
            {validators.data && <StakingEconomics network={network.data} validators={validators.data} />}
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
