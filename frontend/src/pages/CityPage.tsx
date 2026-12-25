import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import { fetchCity, fetchNetwork, fetchWhales, type Whale } from '../lib/api';
import { addBus, addLimo, HEIGHT, hit, newCity, PLACE_INFO, PLACES, skyFor, SKY_WORDS, step, WORLD, type CityBlock, type Hit, type Place } from '../lib/city';
import { cityLabel, drawCity } from '../lib/cityArt';
import { formatCompact, formatUsd } from '../lib/format';
import { stillMotion } from '../lib/motion';
import { cardFonts } from '../lib/tradeCard';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';
import { whaleLine } from '../lib/whales';

const BUS_EVERY = 5000;
const LIMO_EVERY = 11_000;
const none = () => Object.fromEntries(PLACES.map((id) => [id, 0])) as Record<Place, number>;
const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** Runs `work` now and then every `ms`, but only while somebody is looking. */
function useWhileWatched(work: () => void, ms: number) {
  useEffect(() => {
    const go = () => !document.hidden && work();
    go();
    const timer = window.setInterval(go, ms);
    return () => window.clearInterval(timer);
  }, [work, ms]);
}

function Card({ found, whales, close }: { found: NonNullable<Hit>; whales: Whale[]; close: () => void }) {
  let title = '';
  let body: ReactNode = null;
  let link: ReactNode = null;
  if (found.kind === 'person') {
    const { rider } = found.person;
    title = `Going to ${PLACE_INFO[rider.place].name.replace(/^The /, 'the ')}`;
    body = (
      <>
        {rider.app ? `This transaction used ${rider.app}.` : rider.place === 'post' ? 'This transaction is a simple send.' : 'This transaction used an app we do not know by name.'}{' '}
        {rider.ok ? 'It went through.' : 'It failed, so they were turned away at the door. They still paid for the ride.'} The fee was {(rider.fee / 1e9).toLocaleString('en-US', { maximumFractionDigits: 9 })} SOL.
      </>
    );
    link = <Link to={`/tx/${rider.sig}`}>Open this transaction</Link>;
  } else if (found.kind === 'bus') {
    const { block } = found.bus;
    title = `Block ${block.slot.toLocaleString('en-US')}`;
    body = `This bus is carrying ${block.total} transactions, and ${block.failed} of them failed.${block.total > block.riders.length ? ` ${block.riders.length} of them get off here, picked evenly from the whole block.` : ''}`;
    link = <Link to={`/block/${block.slot}`}>Open this block</Link>;
  } else if (found.kind === 'limo') {
    const move = whales.find((w) => w.signature === found.limo.lift.id);
    title = found.limo.lift.label;
    body = move ? whaleLine(move).replace('{from}', move.from.name || 'One wallet').replace('{to}', move.to.name || 'another wallet') : '';
    link = <Link to={`/tx/${found.limo.lift.id}`}>Open this transfer</Link>;
  } else {
    title = PLACE_INFO[found.place].name;
    body = PLACE_INFO[found.place].what;
  }
  return (
    <div className="city-card" role="status">
      <strong>{title}</strong>
      <p>{body}</p>
      {link}
      <button type="button" className="icon" aria-label="Close" onClick={close}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}

export default function CityPage() {
  usePageMeta('Just Another Solana City · Just Another Explorer', 'Solana as a living street. Every bus is a real block, every person is a real transaction, and limos carry the whales.');
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const city = useRef(newCity());
  const view = useRef({ left: 0, wide: 1200, drift: 1, rest: 0 });
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const waiting = useRef<Whale[]>([]);
  const met = useRef(new Set<string>());
  const [picked, setPicked] = useState<Hit>(null);
  const [whales, setWhales] = useState<Whale[]>([]);
  const [last, setLast] = useState<CityBlock | null>(null);
  const [seen, setSeen] = useState({ blocks: 0, total: 0, failed: 0, places: none() });
  const [missed, setMissed] = useState(false);
  const [paused, setPaused] = useState(false);
  const network = useFetch(fetchNetwork, []);
  const { reload } = network;
  useEffect(() => {
    const timer = window.setInterval(() => !document.hidden && reload(), 15_000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const sky = skyFor(last ? last.failed / Math.max(1, last.total) : 0);
  const net = network.data;
  const banner = [net?.sol_price ? `SOL ${formatUsd(net.sol_price)}` : '', net?.tps ? `${net.tps.toLocaleString('en-US')} TRANSACTIONS A SECOND` : ''].filter(Boolean).join('  ·  ') || 'WELCOME TO SOLANA CITY';
  const now = useRef({ sky, banner, picked, paused });
  now.current = { sky, banner, picked, paused };

  const slot = useRef(0);
  useWhileWatched(
    useCallback(() => {
      fetchCity().then(
        (block) => {
          setMissed(false);
          if (block.slot <= slot.current || now.current.paused) return;
          slot.current = block.slot;
          addBus(city.current, block);
          setLast(block);
          setSeen((s) => ({ blocks: s.blocks + 1, total: s.total + block.total, failed: s.failed + block.failed, places: Object.fromEntries(PLACES.map((id) => [id, s.places[id] + block.places[id]])) as Record<Place, number> }));
        },
        () => setMissed(true),
      );
    }, []),
    BUS_EVERY,
  );
  useWhileWatched(
    useCallback(() => {
      fetchWhales(100_000).then(
        ({ moves }) => {
          const fresh = moves.filter((m) => !met.current.has(m.signature));
          fresh.forEach((m) => met.current.add(m.signature));
          waiting.current = [...fresh, ...waiting.current].slice(0, 12);
          setWhales((old) => [...fresh, ...old].slice(0, 200));
        },
        () => {}, // the street is fine without limos
      );
    }, []),
    45_000,
  );
  useWhileWatched(
    useCallback(() => {
      const next = now.current.paused ? undefined : waiting.current.shift();
      if (next) addLimo(city.current, { id: next.signature, label: `${formatUsd(next.usd)} of ${next.symbol}` });
    }, []),
    LIMO_EVERY,
  );

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d', { alpha: false })!;
    void cardFonts().catch(() => {}); // the signs redraw every frame, so they pick the fonts up when ready
    const still = stillMotion();
    let frame = 0;
    let before = performance.now();
    const tick = (at: number) => {
      const dt = Math.min(0.05, (at - before) / 1000); // a tab left in the background picks up where it was
      before = at;
      const box = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const [w, h] = [Math.round(box.width * dpr), Math.round(box.height * dpr)];
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      const v = view.current;
      v.wide = (box.width / Math.max(1, box.height)) * HEIGHT;
      const room = Math.max(0, WORLD - v.wide);
      if (!still && !now.current.paused && !drag.current && at > v.rest) {
        v.left += v.drift * 22 * dt;
        if (v.left <= 0) v.drift = 1;
        if (v.left >= room) v.drift = -1;
      }
      v.left = Math.min(room, Math.max(0, v.left));
      if (!now.current.paused) step(city.current, dt);
      const pick = now.current.picked;
      ctx.setTransform(h / HEIGHT, 0, 0, h / HEIGHT, 0, 0);
      // a window wider than the whole street puts it in the middle
      const left = v.wide > WORLD ? (WORLD - v.wide) / 2 : v.left;
      drawCity(ctx, city.current, { night: document.documentElement.dataset.mode !== 'light', sky: now.current.sky, banner: now.current.banner, left, wide: v.wide, picked: pick?.kind === 'person' ? pick.person : null });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, left: view.current.left, moved: false };
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d) return;
    const by = e.clientX - d.x;
    if (Math.abs(by) > 6) d.moved = true;
    if (d.moved) view.current.left = d.left - (by * view.current.wide) / e.currentTarget.clientWidth;
  };
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    drag.current = null;
    view.current.rest = performance.now() + 9000; // leave the view where it was put for a while
    if (!d || d.moved) return;
    const box = e.currentTarget.getBoundingClientRect();
    const v = view.current;
    const left = v.wide > WORLD ? (WORLD - v.wide) / 2 : v.left;
    setPicked(hit(city.current, left + ((e.clientX - box.left) / box.width) * v.wide, ((e.clientY - box.top) / box.height) * HEIGHT));
  };
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -160, ArrowRight: 160 }[e.key];
    if (!by) return;
    e.preventDefault();
    view.current.left += by;
    view.current.rest = performance.now() + 9000;
  };
  const top = Math.max(1, ...PLACES.map((id) => seen.places[id]));
  const every = net?.slot_time_s ? Math.round(BUS_EVERY / 1000 / net.slot_time_s) : null;
  return (
    <PageTransition>
      <h1>Just Another Solana City</h1>
      <p className="muted swap-intro">This is Solana right now. Every bus is a real block, every person is a real transaction, and they get off at the kind of app they used.</p>
      <div className="city-stage" ref={stage}>
        <canvas ref={canvas} tabIndex={0} role="img" aria-label={`${cityLabel()} The same facts are listed below. Arrow keys look along the street.`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => (drag.current = null)} onKeyDown={keys} />
        <p className="city-hint">{missed && !last ? 'The buses are running late. Trying again.' : 'Drag to look around, tap anything'}</p>
        <div className="city-buttons">
          <button type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>
            {paused ? 'Play' : 'Pause'}
          </button>
          {document.fullscreenEnabled && (
            <button type="button" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen())}>
              Full screen
            </button>
          )}
        </div>
        {picked && <Card found={picked} whales={whales} close={() => setPicked(null)} />}
      </div>
      <div className="city-below">
        <section className="neu-raised card">
          <h2 className="label">Where everybody is going</h2>
          <ul className="city-places">
            {PLACES.map((id) => (
              <li key={id}>
                <p>
                  <strong>{PLACE_INFO[id].name}</strong> <span>{share(seen.places[id], seen.total)}%</span>
                </p>
                <i aria-hidden="true">
                  <motion.b animate={{ width: `${(seen.places[id] / top) * 100}%` }} transition={{ duration: 0.6 }} />
                </i>
                <p className="muted small">{PLACE_INFO[id].what}</p>
              </li>
            ))}
          </ul>
          <p className="muted small">
            From {formatCompact(seen.total)} transactions in the {seen.blocks} {seen.blocks === 1 ? 'block' : 'blocks'} that drove past since you opened this page.
          </p>
        </section>
        <section className="neu-raised card">
          <h2 className="label">How to read the street</h2>
          <dl className="city-key">
            <dt>Buses</dt>
            <dd>
              A bus is one block, a batch of transactions that Solana adds in one go. Solana is far too fast to show them all, so you see one bus every five seconds{every && every > 1 ? `, about one block in every ${every}` : ''}.
            </dd>
            <dt>People</dt>
            <dd>Up to 60 get off each bus, picked evenly from everybody on board.</dd>
            <dt>Turned away</dt>
            <dd>A red cross at the door means the transaction failed. It still took a seat on the bus and paid the fare, but nothing else happened.</dd>
            <dt>Limos</dt>
            <dd>
              Recent transfers of $100,000 or more, from the <Link to="/whales">whale feed</Link>.
            </dd>
            <dt>Weather</dt>
            <dd>
              {last ? `${SKY_WORDS[sky]}, because ${share(last.failed, last.total)}% of the transactions in the last block failed.` : 'It follows how many transactions are failing.'} Under 10% is clear, and over 40% is a storm.
            </dd>
          </dl>
        </section>
      </div>
    </PageTransition>
  );
}
