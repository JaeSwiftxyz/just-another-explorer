import { motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import { Coin } from '../components/MoneyFlow';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import { GapBar, IssuerFacts } from '../components/StockPanel';
import { fetchStocks, type Stock, type StockIssuer } from '../lib/api';
import { formatCompact, formatPrice, formatUsd } from '../lib/format';
import { gapLine, ISSUERS } from '../lib/stocks';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

const SORTS = [
  ['volume', 'Most traded'],
  ['gap', 'Biggest gap'],
  ['holders', 'Most holders'],
] as const;
type Sort = (typeof SORTS)[number][0];
const by: Record<Sort, (s: Stock) => number> = { volume: (s) => s.volume, gap: (s) => Math.abs(s.gap), holders: (s) => s.holders };
const FIRST = 20;

function Row({ stock }: { stock: Stock }) {
  return (
    <motion.li layout="position" className="neu-raised card stock-row">
      <Coin mint={stock.mint} token={stock.token} size={40} />
      <div className="stock-name">
        <Link to={`/token/${stock.mint}`}>
          <strong>{stock.token.symbol || stock.ticker}</strong> <span className="muted">{stock.company}</span>
        </Link>
        <p className="muted small">
          {ISSUERS[stock.issuer].name} · {formatCompact(stock.holders)} holders · {formatUsd(stock.volume)} traded today
        </p>
      </div>
      <div className="stock-gap">
        <GapBar gap={stock.gap} />
        <p className="small">{gapLine(stock)}</p>
      </div>
      <p className="stock-price">
        <strong>{formatPrice(stock.price)}</strong>
        <span className="muted small">
          {stock.listed ? 'share' : 'estimate'} {formatPrice(stock.share)}
        </span>
      </p>
    </motion.li>
  );
}

export default function StocksPage() {
  usePageMeta('Stock tokens, explained · Just Another Explorer', 'What you really own when you buy a stock on Solana, and how far its price is from the real share.');
  const { data, error, reload } = useFetch(fetchStocks, []);
  const [issuer, setIssuer] = useState<StockIssuer | ''>('');
  const [sort, setSort] = useState<Sort>('volume');
  const [all, setAll] = useState(false);
  const stocks = (data?.stocks ?? []).filter((s) => !issuer || s.issuer === issuer).sort((a, b) => by[sort](b) - by[sort](a));
  const chip = (on: boolean, label: string, press: () => void) => (
    <button key={label} type="button" className={on ? 'range-btn active' : 'range-btn'} aria-pressed={on} onClick={press}>
      {label}
    </button>
  );
  return (
    <PageTransition>
      <h1>Stock tokens, explained</h1>
      <p className="muted swap-intro">You can buy Nvidia, SpaceX or OpenAI as a token on Solana. Most are not shares, and two tokens for the same company can give you very different things.</p>
      <h2 className="label">What you really own</h2>
      <ul className="stock-issuers">
        {(Object.keys(ISSUERS) as StockIssuer[]).map((id) => (
          <li key={id} className="neu-raised card">
            <p className="muted small">{ISSUERS[id].name}</p>
            <h3>{ISSUERS[id].what}</h3>
            <IssuerFacts id={id} />
          </li>
        ))}
      </ul>
      <h2 className="label">Token price against the real share</h2>
      <p>The bar grows left when a token is cheaper than the share and right when it is dearer. The US stock market shuts at night, at weekends and on holidays while tokens keep trading, so gaps grow then. PreStocks and Tessera tokens are checked against an estimate. That includes SpaceX and Anthropic, even though both companies are now on the stock market, so compare those with the SPCX and ANT share prices too.</p>
      <div className="chart-range stock-filters" role="group" aria-label="Who issued it">
        {chip(!issuer, 'All', () => setIssuer(''))}
        {(Object.keys(ISSUERS) as StockIssuer[]).map((id) => chip(issuer === id, ISSUERS[id].name, () => setIssuer(id)))}
      </div>
      <div className="chart-range stock-filters" role="group" aria-label="Sort by">
        {SORTS.map(([id, label]) => chip(sort === id, label, () => setSort(id)))}
      </div>
      {error && !data ? (
        <ErrorPanel error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton lines={8} />
      ) : stocks.length === 0 ? (
        <p>None of today’s most traded stock tokens are from this issuer.</p>
      ) : (
        <>
          <ul className="stock-list">
            {(all ? stocks : stocks.slice(0, FIRST)).map((s) => (
              <Row key={s.mint} stock={s} />
            ))}
          </ul>
          {stocks.length > FIRST && !all && (
            <button type="button" className="button" onClick={() => setAll(true)}>
              Show all {stocks.length}
            </button>
          )}
        </>
      )}
      <p className="muted small">The 100 most traded verified stock tokens of the last day, updated every minute. Many issuers do not sell to people in the US or some other countries. Not financial advice.</p>
    </PageTransition>
  );
}
