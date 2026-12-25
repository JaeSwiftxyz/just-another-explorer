import type { LapFacts, LapFlip } from './api';

/** Turns a wallet's facts into the script of one 15 second film. Every line has to be true of the facts it is given. */

export type LapMode = 'hype' | 'roast';
type Line = [number, number][];
export type Moment =
  | { kind: 'flip'; a: string; as: string; b: string; bs: string; cost: number; got: number; line: Line | null; secs: number; big: string; small: string }
  | { kind: 'streak'; vals: number[]; count: number; word: string; letter: string; big: string }
  | { kind: 'stack'; word: string; items: [string, string, string][]; count: number; big: string; small: string }
  | { kind: 'tally'; n: string; word: string; small: string };
export interface Fact {
  n: string;
  s: string;
  bg?: boolean;
  grid?: boolean;
  steps?: number[];
  line?: Line | null;
  was?: { n: string; s: string };
}
export interface LapScript {
  mode: LapMode;
  accent: string;
  name: string;
  date: string;
  days: number[];
  said: [string, string, string];
  dive: [number, string];
  one: Moment;
  two: Moment;
  receipt: { title: string; rows: [string, string][]; total: string; stamp: string };
  facts: Fact[];
  reel: string[];
}

const DAY = 86400;
export const count = (n: number) => Math.round(n).toLocaleString('en-US');
export const money = (n: number) => {
  const v = Math.abs(n);
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e5) return `$${Math.round(v / 1e3)}K`;
  if (v >= 20) return `$${count(v)}`;
  return `$${v.toFixed(2)}`;
};
const price = (n: number) => (n >= 1 ? `$${n.toFixed(2)}` : `$${Number(n.toPrecision(3)).toLocaleString('en-US', { maximumFractionDigits: 12 })}`);
const plural = (n: number, word: string, more = '') => `${count(n)}${more} ${word}${n === 1 && !more ? '' : 'S'}`;
const dayName = (day: number, year = true) => new Date(day * DAY * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' }).toUpperCase().replace('SEPT', 'SEP');
const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 19);

const HYPE = ['WINNER', 'CHAD', 'WHALE', 'GENIUS', 'SNIPER', 'MENACE', 'APE', 'BOSS', 'WIZARD', 'SAVAGE', 'GOAT', 'KILLER', 'ICON', 'MONSTER', 'DIAMONDHAND', 'LEGEND'];
const ROAST = ['FOOL', 'BAGHOLDER', 'CLOWN', 'DEGEN', 'TOURIST', 'MUPPET', 'DONUT', 'GAMBLER', 'PLONKER', 'DIP BUYER', 'MELT', 'NOOB', 'MUG', 'EXIT LIQUIDITY', 'JEET', 'PAPERHAND'];

export function lasted(secs: number): string {
  if (secs < 1) return 'IN ONE SECOND.';
  const [n, unit] = secs < 120 ? [secs, 'SECOND'] : secs < 7200 ? [secs / 60, 'MINUTE'] : secs < 2 * DAY ? [secs / 3600, 'HOUR'] : [secs / DAY, 'DAY'];
  return `IN ${plural(Math.floor(n), unit)}.`;
}

function flip(f: LapFlip): Moment {
  const times = f.got / f.cost;
  const short = f.t - f.from < DAY;
  const when = (t: number) => (short ? clock(t) : dayName(Math.floor(t / DAY)));
  const change = Math.round((times - 1) * 100);
  return {
    kind: 'flip', a: money(f.cost), as: `BOUGHT ${when(f.from)}`, b: money(f.got), bs: `SOLD ${when(f.t)}`, cost: f.cost, got: f.got, line: f.line, secs: f.t - f.from,
    big: times >= 2 ? `×${times >= 100 ? count(times) : times.toFixed(1)}` : `${change < 0 ? '−' : '+'}${Math.abs(change)}%`, small: lasted(f.t - f.from),
  };
}

/** Null when there is not enough history to fill a film without padding it. */
export function lapScript(d: LapFacts, mode: LapMode, label: string): LapScript | null {
  if (d.tx_count < 10 || d.active < 2) return null;
  const p = d.perps;
  const more = d.complete ? '' : '+';
  const atLeast = (n: number) => `${count(n)}${more}`;
  const txs = atLeast(d.tx_count);
  const since = String(new Date(d.first_day * DAY * 1000).getUTCFullYear());
  const worked = Math.floor((1 - d.failed / d.tx_count) * 100);
  const idle = d.last_day - d.first_day + 1 - d.active;
  const hype = mode === 'hype';
  const liquidations = p?.liquidations ?? [];
  // 30 pillars fit on screen; the number above them is always the real one
  const run = (vals: number[], word: string, letter: string): Moment => ({ kind: 'streak', vals: vals.slice(-30).map(Math.abs), count: vals.length, word, letter, big: 'IN A ROW.' });

  type Key = 'flip' | 'run' | 'liq' | 'tx' | 'active' | 'failed' | 'busiest';
  const moments: ([Key, Moment] | false)[] = hype
    ? [
        !!d.best && (d.best.got / d.best.cost >= 1.2 || d.best.got - d.best.cost >= 50) && ['flip', flip(d.best)],
        !!p && p.win_run.length >= 5 && ['run', run(p.win_run, 'WINS', 'W')],
        ['tx', { kind: 'tally', n: txs, word: 'TRANSACTIONS', small: 'AND COUNTING.' }],
        ['active', { kind: 'tally', n: atLeast(d.active), word: 'DAYS ACTIVE', small: 'STILL HERE.' }],
      ]
    : [
        liquidations.length > 0 && ['liq', {
          kind: 'stack', word: 'LIQUIDATED', items: liquidations.slice(-40).map(([coin, side, usd]) => [coin, side.toUpperCase(), `−$${usd.toFixed(2)}`]), count: liquidations.length,
          big: liquidations.length === 1 ? 'ONCE.' : liquidations.length === 2 ? 'TWICE.' : `${count(liquidations.length)} TIMES.`, small: liquidations.length === 1 ? 'ONCE IS ENOUGH.' : 'AND KEPT GOING.',
        }],
        !!d.worst && d.worst.got / d.worst.cost <= 0.85 && ['flip', flip(d.worst)],
        !!p && p.loss_run.length >= 5 && ['run', run(p.loss_run, 'LOSSES', 'L')],
        d.busiest.count >= 20 && ['busiest', { kind: 'tally', n: atLeast(d.busiest.count), word: 'IN ONE DAY', small: 'TOUCH GRASS.' }],
        d.failed >= 20 && ['failed', { kind: 'tally', n: atLeast(d.failed), word: 'FAILED', small: 'SKILL ISSUE.' }],
        ['tx', { kind: 'tally', n: txs, word: 'TRANSACTIONS', small: 'FOR WHAT?' }],
        ['active', { kind: 'tally', n: atLeast(d.active), word: 'DAYS ACTIVE', small: 'GO OUTSIDE.' }],
      ];
  const [one, two] = moments.filter((m): m is [Key, Moment] => !!m);
  const used = new Set<Key>([one[0], two[0]]);

  const quick: (Fact | false | undefined | null)[] = hype
    ? [
        !!p && p.volume >= 1e4 && { n: money(p.volume), s: 'TRADED ON PERPS' },
        !used.has('tx') && { n: txs, s: 'TRANSACTIONS', grid: true },
        !!p?.best_day && p.best_day.usd >= 20 && { n: `+${money(p.best_day.usd)}`, s: `ON PERPS, ${dayName(p.best_day.day, false)}`, steps: p.best_day.pnls },
        d.streak >= 5 && { n: plural(d.streak, 'DAY', more), s: 'WITHOUT A DAY OFF' },
        !!p && p.wins >= 10 && { n: count(p.wins), s: 'WINNING CLOSES' },
        d.coins >= 3 && { n: plural(d.coins, 'COIN', more), s: 'TRADED' },
        d.swaps >= 5 && { n: atLeast(d.swaps), s: 'COIN SWAPS' },
        d.complete && { n: since, s: 'HERE SINCE' },
        !used.has('active') && { n: plural(d.active, 'DAY', more), s: 'ACTIVE ON SOLANA', grid: true },
        { n: atLeast(d.busiest.count), s: `IN ONE DAY, ${dayName(d.busiest.day, false)}`, grid: true },
        worked >= 80 && { n: `${worked}%`, s: 'WENT THROUGH' },
      ]
    : [
        !used.has('run') && !!p && p.loss_run.length >= 3 && { n: `${p.loss_run.length} LOSSES`, s: `IN A ROW.${p.loss_day ? ' ONE DAY.' : ''}`, steps: p.loss_run },
        !used.has('failed') && d.failed >= 5 && { n: atLeast(d.failed), s: 'FAILED TRANSACTIONS', grid: true },
        !!d.early && { n: price(d.early.now), s: 'WHAT IT’S WORTH NOW', was: { n: price(d.early.sold), s: `SOLD ${d.early.symbol.toUpperCase().slice(0, 12)} AT` }, line: d.early.line },
        !!p && p.fees >= 5 && { n: money(p.fees), s: 'PAID IN PERP FEES' },
        !!p?.worst_day && p.worst_day.usd <= -10 && { n: `−${money(p.worst_day.usd)}`, s: `ON PERPS, ${dayName(p.worst_day.day, false)}`, steps: p.worst_day.pnls },
        !used.has('busiest') && d.busiest.count >= 20 && { n: atLeast(d.busiest.count), s: 'IN ONE DAY. TOUCH GRASS.', grid: true },
        d.gap >= 3 && { n: plural(d.gap, 'DAY', more), s: 'GONE WITHOUT A WORD' },
        d.streak >= 3 && { n: plural(d.streak, 'DAY', more), s: 'WITHOUT A BREAK' },
        !used.has('tx') && { n: txs, s: 'TRANSACTIONS. FOR WHAT?', grid: true },
        d.coins >= 1 && { n: plural(d.coins, 'COIN', more), s: 'TRADED. WHY?' },
        Number(d.fees_sol) > 0 && { n: `${Number(Number(d.fees_sol).toPrecision(2))}${more} SOL`, s: 'BURNED ON FEES' },
        !used.has('active') && { n: plural(d.active, 'DAY', more), s: 'SPENT DOING THIS', grid: true },
        d.complete && idle > 0 && { n: plural(idle, 'DAY'), s: 'DOING NOTHING' },
        d.complete && { n: since, s: 'WHEN IT ALL STARTED' },
        { n: atLeast(d.busiest.count), s: 'ON ITS BIGGEST DAY', grid: true },
      ];
  const found = quick.filter((f): f is Fact => !!f);
  while (found.length < 4) found.push({ ...found[found.length % 2] });
  // the first and last land on a full page of colour, which only suits the plain ones
  const plain = (f: Fact) => !f.line && !f.was && !f.grid && !f.steps;
  const four = found.slice(0, 4);
  const ends = [...four.filter(plain), ...four.filter((f) => !plain(f))];
  const facts = [ends[0], ...four.filter((f) => f !== ends[0] && f !== ends[1]), ends[1]].map((f, i) => (i === 0 || i === 3 ? { ...f, bg: true, grid: false } : f));

  const rows: ([string, string] | false)[] = hype
    ? [
        ['TRANSACTIONS', txs],
        ['DAYS ACTIVE', atLeast(d.active)],
        !!d.best && d.best.got / d.best.cost >= 2 && ['BEST FLIP', `x${(d.best.got / d.best.cost).toFixed(1)}`],
        !!p && p.wins > 0 && ['WINNING CLOSES', count(p.wins)],
        !!p && p.win_run.length >= 3 && ['WINS IN A ROW', String(p.win_run.length)],
        !!p && p.volume >= 1000 && ['TRADED ON PERPS', money(p.volume)],
        ['LONGEST STREAK', plural(d.streak, 'DAY', more)],
        d.coins > 0 && ['COINS TRADED', atLeast(d.coins)],
        ['BUSIEST DAY', atLeast(d.busiest.count)],
        d.complete && ['HERE SINCE', since],
        ['WENT THROUGH', `${worked}%`],
      ]
    : [
        liquidations.length > 0 && ['LIQUIDATED', `${liquidations.length}x`],
        !!p && p.loss_run.length >= 3 && ['LOSSES IN A ROW', String(p.loss_run.length)],
        !!p?.worst_day && ['WORST PERPS DAY', `-${money(p.worst_day.usd)}`],
        ['FAILED TXS', atLeast(d.failed)],
        !!p && p.fees >= 1 && ['PERP FEES PAID', money(p.fees)],
        !!d.worst && ['WORST SALE', `-${money(d.worst.cost - d.worst.got)}`],
        ['BUSIEST DAY', atLeast(d.busiest.count)],
        d.gap > 0 && ['LONGEST NAP', plural(d.gap, 'DAY', more)],
        ['NETWORK FEES', `${Number(Number(d.fees_sol).toPrecision(2))}${more} SOL`],
        ['TRANSACTIONS', txs],
        ['DAYS ACTIVE', atLeast(d.active)],
      ];
  const lines = rows.filter((r): r is [string, string] => !!r).slice(0, hype ? 6 : 5);
  if (!hype) lines.push(['LESSONS LEARNED', '0']);

  const day = hype ? (used.has('flip') ? Math.floor(d.best!.t / DAY) : p?.best_day?.day) : p?.worst_day?.day ?? (used.has('flip') ? Math.floor(d.worst!.t / DAY) : undefined);
  const inside = (n: number | undefined): n is number => n !== undefined && n >= d.days_from && n < d.days_from + d.days.length;
  const dive = inside(day) ? day : inside(d.busiest.day) ? d.busiest.day : d.last_day;
  const last = hype ? 'LEGEND' : d.early || used.has('flip') ? 'PAPERHAND' : liquidations.length > 0 ? 'DEGEN' : 'TOURIST';
  return {
    mode, accent: hype ? '#34d399' : '#ff3b5c', name: label, date: dayName(Math.floor(d.made / DAY)), days: d.days,
    said: hype ? ['THEY SAID IT’S', 'JUST ANOTHER', 'WALLET.'] : ['“TRUST ME.', 'I KNOW WHAT', 'I’M DOING.”'], dive: [dive - d.days_from, dayName(dive)],
    one: one[1], two: two[1], facts, reel: [...(hype ? HYPE : ROAST).filter((w) => w !== last), last],
    receipt: hype ? { title: 'VICTORY LAP', rows: lines, total: 'LEGENDARY', stamp: 'CERTIFIED' } : { title: 'WALK OF SHAME', rows: lines, total: 'PAIN', stamp: 'REKT' },
  };
}
