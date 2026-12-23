import { motion } from 'motion/react';
import { useEffect } from 'react';
import DailyPick from '../components/home/DailyPick';
import BlockTicker from '../components/home/BlockTicker';
import Discover from '../components/home/Discover';
import Examples from '../components/home/Examples';
import HowItWorks from '../components/home/HowItWorks';
import RecentSearches from '../components/home/RecentSearches';
import YourStuff from '../components/home/YourStuff';
import TpsChart from '../components/TpsChart';
import PageTransition from '../components/PageTransition';
import SearchBox from '../components/SearchBox';
import StatCard from '../components/StatCard';
import { fetchNetwork } from '../lib/api';
import { duration, formatUsd, pct } from '../lib/format';
import { item, stagger } from '../lib/stagger';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

const POLL_MS = 15_000;

export default function HomePage() {
  usePageMeta('Swift Explorer — Read Solana in plain English.', 'Paste a Solana transaction, wallet, token or slot and read what happened in plain English.');
  const { data, error, loading, reload } = useFetch(fetchNetwork, []);

  // the next poll is timed from the last answer, so a slow node never stacks requests
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(reload, POLL_MS);
    return () => clearTimeout(timer);
  }, [loading, reload]);

  const change = data?.sol_change_24h;
  const cards = [
    { label: 'Slot', value: data?.slot.toLocaleString('en-US') ?? '—' },
    { label: 'Epoch', value: data ? String(data.epoch) : '—', sub: data ? (data.epoch_ends_in === null ? `${data.epoch_progress}%` : `ends in ${duration(data.epoch_ends_in)}`) : undefined, progress: data?.epoch_progress },
    { label: 'TPS', value: data?.tps?.toLocaleString('en-US') ?? '—' },
    {
      label: 'SOL',
      value: formatUsd(data?.sol_price),
      sub: change != null ? `${pct(change)} vs 24h` : pct(change),
      tone: change ? (change > 0 ? ('up' as const) : ('down' as const)) : undefined,
    },
  ];

  return (
    <PageTransition>
      <section className="hero">
        <h1>
          Read Solana in <em>plain English.</em>
        </h1>
        <p className="muted">Transactions, wallets, tokens and blocks — explained.</p>
        <SearchBox />
        <Examples />
        <RecentSearches />
      </section>
      <YourStuff />
      <section aria-labelledby="live-heading">
        <h2 id="live-heading" className="label live">
          <span className="pulse" aria-hidden="true" />
          Live network
        </h2>
        <motion.div className="stats" {...stagger}>
          {cards.map((card) => (
            <motion.div key={card.label} variants={item}>
              <StatCard {...card} />
            </motion.div>
          ))}
        </motion.div>
        {error && (
          <p className="muted small" role="status">
            Live data unavailable — retrying
          </p>
        )}
      </section>
      {data && (
        <div className="home-section">
          <TpsChart points={data.tps_history} />
        </div>
      )}
      <DailyPick />
      <BlockTicker />
      <Discover />
      <HowItWorks />
    </PageTransition>
  );
}
