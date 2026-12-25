import { motion } from 'motion/react';
import { Link, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import HoldersPanel from '../components/HoldersPanel';
import PageTransition from '../components/PageTransition';
import SafetyPanel from '../components/SafetyPanel';
import PriceChart from '../components/PriceChart';
import Skeleton from '../components/Skeleton';
import StatCard from '../components/StatCard';
import StockPanel from '../components/StockPanel';
import TokenBadge from '../components/TokenBadge';
import TokenLife from '../components/TokenLife';
import WatchButton from '../components/WatchButton';
import { fetchToken, type TokenResponse } from '../lib/api';
import { formatCompact, formatPrice, formatUsd, pct, shortId } from '../lib/format';
import { item, stagger } from '../lib/stagger';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

function Facts({ data }: { data: TokenResponse }) {
  const change = data.price_usd === null ? null : data.price_change_24h;
  const cards = [
    {
      label: 'Price',
      value: formatPrice(data.price_usd),
      sub: data.price_usd === null ? undefined : pct(change),
      tone: change ? (change > 0 ? ('up' as const) : ('down' as const)) : undefined,
    },
    { label: 'Market cap', value: formatUsd(data.mcap) },
    { label: 'FDV', value: formatUsd(data.fdv) },
    { label: 'Holders', value: formatCompact(data.holders_count) },
    { label: 'Supply', value: formatCompact(Number(data.supply)) },
  ];
  return (
    <>
      <p className="label">token</p>
      <h1>
        <TokenBadge token={data.token} size={44} />
      </h1>
      <div className="token-actions">
        <WatchButton kind="token" id={data.mint} label={data.token.known ? `${data.token.symbol} — ${data.token.name}` : shortId(data.mint)} />
        <Link to={`/scam-check/${data.mint}`} className="button watch-button">
          Scam check
        </Link>
      </div>
      {!data.token.known && <p className="muted">Not in Jupiter's verified list — showing on-chain data only.</p>}

      <motion.div className="stats block" {...stagger}>
        {cards.map((card) => (
          <motion.div key={card.label} variants={item}>
            <StatCard {...card} />
          </motion.div>
        ))}
      </motion.div>
      {data.stock && <StockPanel stock={data.stock} />}
      <SafetyPanel safety={data.safety} />
      <PriceChart mint={data.mint} />
      <TokenLife mint={data.mint} />
      <HoldersPanel mint={data.mint} />
    </>
  );
}

export default function TokenPage() {
  const { mint = '' } = useParams();
  const { data, error, reload } = useFetch(() => fetchToken(mint), [mint]);
  usePageMeta(
    data ? `${data.token.known ? `${data.token.symbol.toLowerCase() === data.token.name.toLowerCase() ? data.token.name : `${data.token.symbol} (${data.token.name})`} Price, Chart and Safety Check` : `Token ${shortId(data.mint)}`} | Just Another Explorer` : 'Token | Just Another Explorer',
    data?.token.known ? `${data.token.name} on Solana: live price, chart, market cap, biggest holders and safety checks, explained in plain English.` : undefined,
  );

  return (
    <PageTransition>
      {data ? <Facts data={data} /> : error ? <ErrorPanel error={error} onRetry={reload} /> : <Skeleton lines={5} />}
    </PageTransition>
  );
}
