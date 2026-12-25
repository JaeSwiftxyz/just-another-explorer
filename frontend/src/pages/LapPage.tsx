import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import { LapLink } from '../components/LapButtons';
import PageTransition from '../components/PageTransition';
import { ApiRequestError, fetchLap, type LapFacts, type LapProgress } from '../lib/api';
import { shortId } from '../lib/format';
import { createFilm, LAP_SECONDS } from '../lib/lapFilm';
import { lapScript, type LapMode, type LapScript } from '../lib/lapScript';
import { canMakeVideo, lapFonts, lapSound, lapVideo } from '../lib/lapVideo';
import { shareUrl } from '../lib/share';
import { usePageMeta } from '../lib/usePageMeta';

const POSTER = 1.7; // a still that shows the opening line

/** Keeps asking until the server has read the whole wallet; each answer says how far it has got. */
function useLap(id: string) {
  const [state, setState] = useState<{ id: string; facts: LapFacts | null; progress: LapProgress | null; error: ApiRequestError | null }>({ id, facts: null, progress: null, error: null });
  const [run, setRun] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ id, facts: null, progress: null, error: null });
    void (async () => {
      let misses = 0;
      while (live) {
        try {
          const got = await fetchLap(id);
          if (!live) return;
          misses = 0;
          if (got.done) return setState({ id, facts: got, progress: null, error: null });
          setState({ id, facts: null, progress: got, error: null });
          await new Promise((done) => setTimeout(done, 600));
        } catch (e) {
          const error = e instanceof ApiRequestError ? e : new ApiRequestError(0, 'offline');
          // the server keeps its place, so one missed answer from a node is worth asking again
          if (error.status === 429 || error.status === 400 || ++misses > 3) {
            if (live) setState({ id, facts: null, progress: null, error });
            return;
          }
          await new Promise((done) => setTimeout(done, 1500));
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [id, run]);
  return { ...(state.id === id ? state : { facts: null, progress: null, error: null }), retry: () => setRun(run + 1) };
}

function Player({ script, address }: { script: LapScript; address: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useMemo(createFilm, []);
  const stop = useRef<() => void>(() => {});
  const alive = useRef(true);
  const [playing, setPlaying] = useState(false);
  const [making, setMaking] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const [copied, setCopied] = useState(false);
  const [video, setVideo] = useState('');
  const fileName = `${script.mode === 'hype' ? 'victory-lap' : 'walk-of-shame'}-${script.name.replace(/[^a-z0-9.-]+/gi, '')}.mp4`;

  const draw = (t: number, blur?: number) => {
    const ctx = canvas.current?.getContext('2d', { alpha: false });
    if (ctx) film(ctx, script, t, blur);
  };
  useEffect(() => {
    alive.current = true;
    draw(POSTER);
    void lapFonts().then(() => alive.current && draw(POSTER));
    return () => {
      alive.current = false;
      stop.current();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script]);
  useEffect(() => () => URL.revokeObjectURL(video), [video]);

  const play = async () => {
    if (playing) return stop.current();
    setPlaying(true);
    const audio = new AudioContext(); // made inside the click, or phones keep it silent
    let on = true;
    stop.current = () => {
      if (!on) return;
      on = false;
      void audio.close();
      stop.current = () => {};
      if (alive.current) {
        setPlaying(false);
        draw(POSTER);
      }
    };
    const end = stop.current;
    let from = performance.now() / 1000;
    let clock = () => performance.now() / 1000 - from;
    try {
      void audio.resume();
      const [bytes] = await Promise.all([lapSound(script.mode), lapFonts()]);
      const source = audio.createBufferSource();
      source.buffer = await audio.decodeAudioData(bytes.buffer as ArrayBuffer);
      if (!on) return;
      source.connect(audio.destination);
      from = audio.currentTime + 0.06;
      source.start(from, 1024 / 48000);
      clock = () => audio.currentTime - from - (audio.outputLatency || 0);
    } catch {
      from = performance.now() / 1000; // no sound is still a film
    }
    if (!on) return;
    let blur = 3;
    const frame = () => {
      if (!on) return;
      const t = clock();
      if (t >= LAP_SECONDS) return end();
      const before = performance.now();
      draw(Math.max(0, t), blur);
      // slower machines get less motion blur rather than dropped frames
      if (performance.now() - before > 12 && blur > 1) blur--;
      requestAnimationFrame(frame);
    };
    frame();
  };

  const make = async () => {
    stop.current();
    setProblem('');
    setMaking(0);
    try {
      const file = await lapVideo(script, (part) => alive.current && setMaking(part), () => !alive.current);
      if (!file || !alive.current) return;
      const url = URL.createObjectURL(file);
      setVideo(url);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
    } catch {
      if (alive.current) setProblem('This browser could not make the video. Try an up-to-date Chrome, Edge or Safari on a computer.');
    }
    if (alive.current) setMaking(null);
  };

  const last = script.reel[script.reel.length - 1].toLowerCase();
  const title = script.mode === 'hype' ? 'victory lap' : 'walk of shame';
  return (
    <>
      <div className="lap-stage">
        <canvas ref={canvas} width={1920} height={1080} role="img" aria-label={`${title}: ${script.receipt.rows.map((r) => r.join(' ')).join(', ')}`} />
        <button type="button" className={playing ? 'lap-play on' : 'lap-play'} disabled={making !== null} onClick={() => void play()} aria-label={playing ? 'Stop the film' : 'Play the film, with sound'}>
          <span>
            <svg viewBox="0 0 11 12" aria-hidden="true">
              <path d="M1 .8v10.4L10.4 6z" />
            </svg>
          </span>
        </button>
      </div>
      <div className="lap-actions">
        {video ? (
          <a className="button primary" href={video} download={fileName}>
            Save the video again
          </a>
        ) : (
          <button type="button" className="button primary" disabled={making !== null || !canMakeVideo()} onClick={() => void make()}>
            {making === null ? 'Download video' : `Making your video, ${Math.round(making * 100)}%`}
          </button>
        )}
        <a className="button" href={shareUrl(`Just another ${last}. This Solana wallet’s ${title}:`, window.location.origin + window.location.pathname)} target="_blank" rel="noopener noreferrer">
          Share on X
        </a>
        <button type="button" className="button" onClick={() => void navigator.clipboard.writeText(window.location.href).then(() => setCopied(true))}>
          {copied ? 'Link copied' : 'Copy link'}
        </button>
        <LapLink address={address} mode={script.mode === 'hype' ? 'roast' : 'hype'} />
      </div>
      <p className="muted small" role="status">
        {problem || (!canMakeVideo() ? 'This browser can play the film but not save it. Open the page in an up-to-date Chrome, Edge or Safari to download it.' : making !== null ? 'Your browser is making the file. Keep this tab open until it finishes.' : '')}
      </p>
    </>
  );
}

const STAGE = { history: 'transactions read so far', perps: 'transactions read. Now its perps trades', prices: 'transactions read. Now looking up what everything was worth' };

export default function LapPage({ mode }: { mode: LapMode }) {
  const { id = '' } = useParams();
  const { facts, progress, error, retry } = useLap(id);
  const script = useMemo(() => (facts ? lapScript(facts, mode, facts.name || shortId(id)) : null), [facts, mode, id]);
  const title = mode === 'hype' ? 'Victory lap' : 'Walk of shame';
  usePageMeta(`${title} ${shortId(id)} · Just Another Explorer`, `The ${mode === 'hype' ? 'best' : 'worst'} moments of a Solana wallet, turned into a 15 second film.`);
  if (error) return <PageTransition><ErrorPanel error={error} onRetry={retry} /></PageTransition>;
  return (
    <PageTransition>
      <div style={{ '--lap': mode === 'hype' ? '#34d399' : '#ff3b5c' } as React.CSSProperties}>
        <div className="lap-head">
          <div>
            <h1>{title}</h1>
            <p className="muted">
              {mode === 'hype' ? 'The best moments of' : 'The worst moments of'} <span className="mono">{facts?.name || shortId(id)}</span>, in 15 seconds. It flashes a lot, and it has sound.
            </p>
          </div>
          <Link to={`/address/${id}`} className="button">
            Back to the wallet
          </Link>
        </div>
        {script ? (
          <Player key={`${id}-${mode}`} script={script} address={id} />
        ) : (
          <div className="lap-stage">
            <div className="lap-wait" role="status">
              {facts ? (
                <p>
{facts.complete
                    ? `Not enough history for a film yet. It needs at least 10 transactions over two days, and this wallet has ${facts.tx_count} over ${facts.active}.`
                    : `This wallet is too busy for a film. Its newest ${facts.tx_count.toLocaleString('en-US')} transactions, the most read here, all happened in one day.`}
                </p>
              ) : (
                <>
                  <strong>{(progress?.read ?? 0).toLocaleString('en-US')}</strong>
                  <p>{progress ? STAGE[progress.stage] : 'Opening the wallet'}</p>
                  <p className="small">Most wallets take a few seconds. A very busy one can take half a minute.</p>
                </>
              )}
            </div>
          </div>
        )}
        {facts && script && (
          <p className="muted small lap-notes">
            Every number comes from public blockchain records: {facts.complete ? 'all' : 'the newest'} {facts.tx_count.toLocaleString('en-US')} transactions of this wallet{facts.perps && ', plus its Jupiter Perps trades'}.
            {!facts.perps_read && ' Its perps trades could not all be read just now, so some may be missing.'} A profit or loss is what one sale brought in against what those coins cost on average, in dollars on the day. Perps trades on other apps are not counted.
            {mode === 'hype' && ' This film only picks good moments, so it does not say whether the wallet is up overall.'}
          </p>
        )}
      </div>
    </PageTransition>
  );
}
