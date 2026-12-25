import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import type { Stock, StockIssuer } from '../lib/api';
import { formatPrice } from '../lib/format';
import { gapLine, hundred, ISSUERS, reach } from '../lib/stocks';

/** Grows from the middle: left when the token is cheaper than the share, right when it is dearer. */
export function GapBar({ gap }: { gap: number }) {
  const width = reach(gap);
  return (
    <span className="gap-bar" aria-hidden="true">
      <motion.i
        className={Math.abs(gap) < 1 ? '' : gap > 0 ? 'dear' : 'cheap'}
        initial={{ width: 0 }}
        whileInView={{ width: `${width}%` }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        style={gap > 0 ? { left: '50%' } : { right: '50%' }}
      />
    </span>
  );
}

export function IssuerFacts({ id }: { id: StockIssuer }) {
  const who = ISSUERS[id];
  return (
    <>
      <p>{who.detail}</p>
      <dl className="stock-rights">
        <dt>Swap it for the share?</dt>
        <dd>{who.swap}</dd>
        <dt>Shareholder votes?</dt>
        <dd>{who.votes}</dd>
        <dt>Dividends?</dt>
        <dd>{who.dividends}</dd>
      </dl>
      <p className="muted small">
        <a href={who.source} target="_blank" rel="noopener noreferrer">
          How {who.name} explains it
        </a>
      </p>
    </>
  );
}

export default function StockPanel({ stock }: { stock: Stock }) {
  return (
    <section className="neu-raised card stock-panel" aria-labelledby="stock-heading">
      <h2 id="stock-heading" className="label">
        This is a stock token
      </h2>
      <p className="stock-lead">
        <strong>{ISSUERS[stock.issuer].what}</strong>
      </p>
      <div className="stock-prices">
        <p>
          <span className="muted small">This token</span>
          <strong>{formatPrice(stock.price)}</strong>
        </p>
        <GapBar gap={stock.gap} />
        <p>
          <span className="muted small">{stock.listed ? `Real ${stock.ticker} share` : 'Estimated value'}</span>
          <strong>{formatPrice(stock.share)}</strong>
        </p>
      </div>
      <p>
        {gapLine(stock)}. $100 of this token gets you {hundred(stock)} worth of {stock.listed ? 'the share' : 'that estimate'}.
      </p>
      <IssuerFacts id={stock.issuer} />
      <p className="muted small">
        <Link to="/stocks">Compare every stock token</Link>
      </p>
    </section>
  );
}
