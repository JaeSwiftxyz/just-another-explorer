import { motion } from 'motion/react';
import { Link, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import Fields from '../components/Fields';
import Monogram from '../components/Monogram';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import StatCard from '../components/StatCard';
import WatchButton from '../components/WatchButton';
import { fetchValidator } from '../lib/api';
import { formatCompact, shortId } from '../lib/format';
import { item, stagger } from '../lib/stagger';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

function rate(value: number | null): string | undefined {
  if (value === null) return undefined;
  return `${(value <= 1 ? value * 100 : value).toFixed(2)}%`;
}

function Facts({ data }: { data: Awaited<ReturnType<typeof fetchValidator>> }) {
  const name = data.name !== '' ? data.name : `Validator ${shortId(data.vote)}`;
  const cards = [
    { label: 'Stake', value: `${formatCompact(Number(data.stake_sol))} SOL`, sub: `${data.share_pct.toFixed(2)}% of stake` },
    { label: 'Commission', value: `${data.commission}%` },
    { label: 'Uptime', value: rate(data.uptime) ?? '—' },
    { label: 'Skip rate', value: rate(data.skip_rate) ?? '—' },
  ];
  const location = [data.city, data.country].filter((part) => part !== '').join(', ');
  return (
    <>
      <p className="label">validator</p>
      <h1 className="row">
        {data.logo ? (
          <img src={data.logo} alt="" width={44} height={44} className="token-logo" />
        ) : (
          <Monogram text={name} seed={data.vote} size={44} />
        )}
        <span>{name}</span>
        <WatchButton kind="validator" id={data.vote} label={name} />
      </h1>
      <motion.div className="stats block" {...stagger}>
        {cards.map((card) => (
          <motion.div key={card.label} variants={item}>
            <StatCard {...card} />
          </motion.div>
        ))}
      </motion.div>

      <h2 className="label">Details</h2>
      <Fields
        fields={[
          ['Vote account', <Link to={`/address/${data.vote}`} className="mono">{shortId(data.vote)}</Link>],
          ['Status', data.delinquent ? 'Delinquent' : 'Active'],
          data.website !== '' && ['Website', <a href={data.website} target="_blank" rel="noopener noreferrer">{data.website.replace(/^https?:\/\//, '')}</a>],
          location !== '' && ['Location', location],
          data.client !== '' && ['Client', data.client],
          data.version !== '' && ['Version', <span className="mono">{data.version}</span>],
          ['Jito / MEV', data.jito ? 'yes' : 'no'],
          data.rank !== null && ['StakeWiz rank', `#${data.rank}`],
        ]}
      />
    </>
  );
}

export default function ValidatorPage() {
  const { vote = '' } = useParams();
  const { data, error, reload } = useFetch(() => fetchValidator(vote), [vote]);
  const title = data ? `${data.name !== '' ? data.name : shortId(data.vote)}: Solana Validator Stake and Commission | Just Another Explorer` : 'Validator | Just Another Explorer';
  usePageMeta(title, data ? `${data.share_pct.toFixed(2)}% of stake · ${data.commission}% commission on Solana.` : undefined);

  return (
    <PageTransition>
      {data ? <Facts data={data} /> : error ? <ErrorPanel error={error} onRetry={reload} /> : <Skeleton lines={5} />}
    </PageTransition>
  );
}
