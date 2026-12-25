import { motion, useInView, useScroll } from 'motion/react';
import { useRef, useState } from 'react';
import charts from '../../../../lib/history-charts.json';
import history from '../../../../lib/history.json';
import { formatPrice, formatUsd } from '../../lib/format';
import { dateWords, weekDate, type Weekly } from '../../lib/history';
import { figureUrl, type Article } from '../../lib/learn';
import LineChart from '../LineChart';
import Monogram from '../Monogram';
import StatCard from '../StatCard';
import GlossaryText from './GlossaryText';
import HashChain from './HashChain';

type PhotoId = keyof typeof history.photos;
const EASE = [0.16, 1, 0.3, 1] as const;
const KIND: Record<string, string> = { build: 'Technology', growth: 'Milestone', setback: 'Setback' };
const site = (url: string) => new URL(url).hostname.replace(/^(www|app|usa)\./, '');

function Photo({ id, eager }: { id: PhotoId; eager?: boolean }) {
  const p = history.photos[id];
  return (
    <figure className="history-photo">
      <span>
        <img src={figureUrl(p.src)} width={p.w} height={p.h} alt={p.alt} loading={eager ? 'eager' : 'lazy'} />
      </span>
      <figcaption className="muted small">
        {p.caption} Photo: <a href={p.page} target="_blank" rel="noopener noreferrer">{p.by}</a>,{' '}
        <a href={p.licence_url} target="_blank" rel="noopener noreferrer">{p.licence}</a>, resized.
      </figcaption>
    </figure>
  );
}

function Chapter({ section: [heading, body] }: { section: [string, string] }) {
  return (
    <section>
      <h2>{heading}</h2>
      <p>
        <GlossaryText text={body} />
      </p>
    </section>
  );
}

function Chart({ title, series, format, note }: { title: string; series: Weekly; format: (n: number) => string; note: string }) {
  const [at, setAt] = useState<number | null>(null);
  const last = series.values.length - 1;
  const i = at ?? last;
  return (
    <div className="history-chart">
      <h3>{title}</h3>
      <p className="chart-readout">
        <strong>{format(series.values[i])}</strong> <span className="muted small">week of {dateWords(weekDate(series, i))}</span>
      </p>
      <LineChart values={series.values} at={at} onAt={setAt} label={`${title}, from ${format(series.values[0])} to ${format(series.values[last])}`} height={180} />
      <div className="chart-axis muted small">
        <span>{weekDate(series, 0).slice(0, 4)}</span>
        <span>{weekDate(series, last).slice(0, 4)}</span>
      </div>
      <p className="muted small">{note}</p>
    </div>
  );
}

/** Published counts placed by their real dates, so the gaps between them stay honest. */
function Holders() {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const [low, high] = [140, 180];
  const times = history.holders.map((h) => Date.parse(h.date));
  const left = (t: number) => 7 + ((t - times[0]) / (times[times.length - 1] - times[0])) * 86;
  const top = (m: number) => ((high - m) / (high - low)) * 100;
  const points = history.holders.map((h, i) => ({ ...h, x: left(times[i]), y: top(h.millions) }));
  return (
    <div ref={ref} className="holders-chart">
      <div role="img" aria-label={points.map((p) => `${dateWords(p.date)}: ${p.millions} million`).join('. ')}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <motion.path
            d={points.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ')}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: seen ? 1 : 0 }}
            transition={{ duration: 1.8, ease: 'easeInOut' }}
          />
        </svg>
        {points.map((p, i) => (
          <motion.span
            key={p.date}
            className="holders-point"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            initial={{ opacity: 0 }}
            animate={{ opacity: seen ? 1 : 0 }}
            transition={{ duration: 0.4, delay: 0.2 + i * 0.5 }}
          >
            <strong>{p.millions}m</strong>
            <small>{dateWords(p.date.slice(0, 7)).replace(/^(\w{3})\w* /, '$1 ')}</small>
          </motion.span>
        ))}
      </div>
    </div>
  );
}

function Timeline() {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 65%', 'end 65%'] });
  return (
    <ol ref={ref} className="history-line">
      <motion.li className="history-rail" style={{ scaleY: scrollYProgress }} aria-hidden="true" />
      {history.events.map((e, i) => {
        const year = e.date.slice(0, 4);
        return (
          <motion.li key={e.title} className={`history-event ${e.kind}`} initial={{ opacity: 0, x: 24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.55, ease: EASE }}>
            {history.events[i - 1]?.date.slice(0, 4) !== year && <span className="history-year" aria-hidden="true">{year}</span>}
            <p className="small history-when">
              <time dateTime={e.date}>{dateWords(e.date)}</time> <span className="history-kind">{KIND[e.kind]}</span>
            </p>
            <h3>{e.title}</h3>
            <p>{e.text}</p>
            {e.photo && <Photo id={e.photo as PhotoId} />}
            <a className="small" href={e.source} target="_blank" rel="noopener noreferrer">
              Source: {site(e.source)}
            </a>
          </motion.li>
        );
      })}
    </ol>
  );
}

/** The long-form history guide: the story chapters with photos, the whitepaper, a timeline and the numbers around them. */
export default function History({ sections }: { sections: Article['sections'] }) {
  const [night, paper, name, boom, comeback, next] = sections;
  return (
    <div className="history">
      <Photo id="beach" eager />
      <div className="stats">
        <StatCard label="First block" value="16 Mar 2020" sub="the network goes live" />
        <StatCard label="Transactions" value="572.7 billion" sub="to 25 Dec 2026, votes included" />
        <StatCard label="Record SOL price" value="$293.31" sub="19 Jan 2025" />
        <StatCard label="Addresses with SOL" value="176.5 million" sub="23 Aug 2026" />
      </div>

      <div className="history-pair">
        <Chapter section={night} />
        <Photo id="toly" />
      </div>

      <Chapter section={paper} />
      <div className="whitepaper">
        <div className="whitepaper-page">
          <p className="whitepaper-title">Solana: A new architecture for a high performance blockchain</p>
          <p className="small">Anatoly Yakovenko</p>
          <blockquote cite="https://solana.com/solana-whitepaper.pdf">
            “This paper proposes a new blockchain architecture based on Proof of History (PoH) - a proof for verifying order and passage of time between events.”
          </blockquote>
        </div>
        <div>
          <h3>What it says, in plain English</h3>
          <dl>
            <dt>A shared clock</dt>
            <dd>A chain of calculations proves how much time has passed and which message came first.</dd>
            <dt>One leader at a time</dt>
            <dd>One computer puts transactions in order. The others repeat the work and check it.</dd>
            <dt>Votes backed by money</dt>
            <dd>Computers lock up coins to vote, and can lose them for voting for two versions of history.</dd>
            <dt>A bold claim</dt>
            <dd>Up to 710,000 transactions a second on a fast connection. That was the paper’s calculation, not a speed the live network has run at.</dd>
          </dl>
          <p className="whitepaper-links">
            <a className="button" href="https://solana.com/solana-whitepaper.pdf" target="_blank" rel="noopener noreferrer">
              Read the whitepaper (PDF)
            </a>
            <a href="https://github.com/solana-labs/whitepaper" target="_blank" rel="noopener noreferrer">
              See its edits and translations
            </a>
          </p>
        </div>
      </div>
      <HashChain />

      <div className="history-pair">
        <Chapter section={name} />
        <Photo id="qualcomm" />
      </div>

      <h2>The people</h2>
      <ul className="history-people">
        {history.people.map((p) => (
          <li key={p.name} className={p.photo ? 'with-photo' : undefined}>
            {p.photo ? <Photo id={p.photo as PhotoId} /> : p.face && <img className="history-face" src={figureUrl(p.face.src)} width={112} height={112} alt={p.face.alt} loading="lazy" />}
            <div>
              <h3>{p.name}</h3>
              <p className="small history-role">{p.role}</p>
              <p>{p.text}</p>
              <a className="small" href={p.source} target="_blank" rel="noopener noreferrer">
                Source: {site(p.source)}
              </a>
              {p.face?.page && (
                <span className="muted small">
                  {' · '}Photo:{' '}
                  <a href={p.face.page} target="_blank" rel="noopener noreferrer">
                    {p.face.credit}
                  </a>
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="muted small">
        The small portraits are used with permission and cropped.
      </p>

      <Chapter section={boom} />
      <Chapter section={comeback} />

      <h2>The timeline</h2>
      <Timeline />

      <h2>Solana in numbers</h2>
      <p className="muted small">Move along a line, or use the arrow keys, to read any week.</p>
      <div className="history-charts">
        <Chart title="Price of one SOL" series={charts.price} format={formatPrice} note="The price at the end of each week, so the record of $293.31, set within a week, does not show." />
        <Chart title="Money held in Solana apps" series={charts.tvl} format={formatUsd} note="Deposits in lending, trading and savings apps. It moves with the price of SOL, because much of it is SOL." />
        <Chart title="Digital dollars on Solana" series={charts.dollars} format={formatUsd} note="Stablecoins such as USDC and USDT, valued in US dollars." />
        <Chart title="Traded each week" series={charts.trading} format={formatUsd} note="Swaps on Solana exchanges. The peak is the week the Trump memecoin launched." />
      </div>
      <p className="muted small">
        Figures from{' '}
        <a href="https://defillama.com/chain/solana" target="_blank" rel="noopener noreferrer">
          DefiLlama
        </a>
        , up to {dateWords(charts.updated)}.
      </p>

      <h2>How many people hold SOL?</h2>
      <p>
        Nobody can say exactly. An address is not a person: one person can have many, and an exchange can hold SOL for millions of customers in a few. The best we can show is one company’s count of addresses holding SOL, which grew by
        about 28 million in ten months, even while the price fell.
      </p>
      <Holders />
      <p className="muted small">
        Counted by Token Terminal, as reported by{' '}
        <a href={history.holders[0].source} target="_blank" rel="noopener noreferrer">
          AMBCrypto
        </a>{' '}
        and{' '}
        <a href={history.holders[history.holders.length - 1].source} target="_blank" rel="noopener noreferrer">
          Solana Compass
        </a>
        . The chart starts at 140 million, not zero, and joins the four published counts with straight lines. We found no free count going back to 2020, and different counters disagree: Glassnode found{' '}
        <a href="https://www.newsbtc.com/news/solana/solana-hits-new-milestone-wallets-holding-0-1-sol-reach-record-high/" target="_blank" rel="noopener noreferrer">
          11.44 million addresses
        </a>{' '}
        with at least 0.1 SOL in July 2025.
      </p>

      <Chapter section={next} />
    </div>
  );
}
