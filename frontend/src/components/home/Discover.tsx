import { Link } from 'react-router-dom';
import { fetchHome, type HomeResponse } from '../../lib/api';
import { formatCompact, formatUsd, pct, shortId } from '../../lib/format';
import { useFetch } from '../../lib/useFetch';
import Monogram from '../Monogram';
import Skeleton from '../Skeleton';
import Spark from '../Spark';

function Logo({ src, name, seed }: { src: string | null; name: string; seed: string }) {
  return src ? (
    <img src={src} alt="" width={28} height={28} className="token-logo" loading="lazy" />
  ) : (
    <Monogram text={name || seed} seed={seed} size={28} />
  );
}

function Trending({ tokens }: { tokens: HomeResponse['trending'] }) {
  return (
    <section className="home-section" aria-labelledby="trending-heading">
      <h2 id="trending-heading" className="label">
        Trending tokens, 24h
      </h2>
      <ul className="tiles">
        {tokens.map((t) => (
          <li key={t.mint}>
            <Link to={`/token/${t.mint}`} className="neu-raised tile">
              <span className="row">
                <Logo src={t.logo} name={t.symbol} seed={t.mint} />
                <strong>{t.symbol}</strong>
              </span>
              <Spark values={t.spark ?? []} up={(t.change_24h ?? 0) >= 0} />
              <span className="tile-value">{formatUsd(t.price_usd)}</span>
              {t.change_24h !== null && (
                <span className="small" style={{ color: t.change_24h >= 0 ? 'var(--up)' : 'var(--down)' }}>
                  {pct(t.change_24h)}
                </span>
              )}
              <span className="muted small">{t.flags}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="muted small">
        Verified tokens only. The flags cover minting and freezing, not every risk. Trending is not advice.
      </p>
    </section>
  );
}

function TopValidators({ validators }: { validators: HomeResponse['validators'] }) {
  return (
    <section className="home-section" aria-labelledby="top-validators-heading">
      <h2 id="top-validators-heading" className="label">
        Top validators
      </h2>
      <ul className="neu-raised card rows">
        {validators.map((v) => (
          <li key={v.vote}>
            <Link to={`/validator/${v.vote}`} className="row">
              <Logo src={v.logo} name={v.name} seed={v.vote} />
              <span>{v.name || shortId(v.vote)}</span>
              <span className="amount">
                {formatCompact(Number(v.stake_sol))} SOL · {v.share_pct.toFixed(2)}%
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/network" className="button">
        All validators
      </Link>
    </section>
  );
}

export default function Discover() {
  const { data } = useFetch(fetchHome, []);
  // extras only: the page stands without them, so a failure shows nothing
  if (!data) return <Skeleton lines={3} />;
  return (
    <>
      {data.halt_count !== null && (
        <p className="halt-note">
          <strong>{data.halt_count} validators</strong> together could halt Solana. <Link to="/network">See the network</Link>
        </p>
      )}
      {data.trending.length > 0 && <Trending tokens={data.trending} />}
      {data.validators.length > 0 && <TopValidators validators={data.validators} />}
    </>
  );
}
