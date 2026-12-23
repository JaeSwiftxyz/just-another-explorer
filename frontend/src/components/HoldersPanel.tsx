import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { fetchHolders } from '../lib/api';
import { formatCompact, shortId } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import { useFetch } from '../lib/useFetch';
import Skeleton from './Skeleton';

export default function HoldersPanel({ mint }: { mint: string }) {
  const { data, error } = useFetch(() => fetchHolders(mint), [mint]);
  const nicknames = useNicknames();
  const max = Math.max(1, ...(data?.holders.map((h) => h.pct) ?? []));
  return (
    <section className="neu-raised card" aria-labelledby="holders-heading">
      <h2 id="holders-heading" className="label">
        Top 10 holders
      </h2>
      {error ? (
        <p className="muted">Holder data is unavailable for this token right now.</p>
      ) : !data ? (
        <Skeleton lines={4} />
      ) : (
        <>
          <p>
            Together they hold <strong>{data.top10_pct}%</strong>, or <strong>{data.top10_wallets_pct}%</strong> leaving out trading pools.
            {data.total_holders !== null && ` ${formatCompact(data.total_holders)} holders in all.`}
          </p>
          <ol className="holders">
            {data.holders.map((h, i) => (
              <li key={i}>
                <Link to={`/address/${h.owner}`} className="hl address small">
                  {nicknames[h.owner] ?? (h.label || shortId(h.owner))}
                </Link>
                <span className="holder-track" aria-hidden="true">
                  <motion.span
                    className={h.pool ? 'holder-bar pool' : 'holder-bar'}
                    initial={{ width: 0 }}
                    whileInView={{ width: `${(h.pct / max) * 100}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.7, delay: i * 0.06, ease: 'easeOut' }}
                  />
                </span>
                <span className="mono small">{h.pct}%</span>
              </li>
            ))}
          </ol>
          <p className="muted small">
            Faded bars are trading pools. A few wallets holding a large share can move the price sharply. Data from RugCheck.
          </p>
        </>
      )}
    </section>
  );
}
