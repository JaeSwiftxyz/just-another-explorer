import type { LapFacts } from './api';
import { ANIMALS, drawAnimal, EXTRAS, INK, PATTERNS, type Animal, type Extra, type Pattern } from './cardArt';
import { count, lasted, money } from './lapScript';

/** Turns a wallet's facts into a trading card. Every number printed on it is a real one. */

export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] as const;
export type Rarity = (typeof RARITIES)[number];
export interface CardStat {
  label: string;
  /** null when it could not be read */
  value: number | null;
  text: string;
  /** 1 to 99, for the bar and the rarity */
  score: number;
  /** the history was too long to read in full, so the real number may be higher */
  open: boolean;
}
export interface TradeCard {
  name: string;
  animal: Animal;
  line: string;
  stats: CardStat[];
  rarity: Rarity;
  pattern: Pattern;
  extra: Extra;
  made: string;
}

const YEAR = 365;
const hash = (text: string) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
// each step up the bar takes several times more than the last, so a small wallet still shows something
const climb = (value: number, top: number) => Math.min(99, Math.max(1, Math.round((99 * Math.log1p(value)) / Math.log1p(top))));

/** The first habit that fits, most telling first. */
function nature(d: LapFacts, held: number | null, age: number): [Animal, string] {
  const liquidated = d.perps?.liquidations.length ?? 0;
  const volume = d.perps?.volume ?? 0;
  const flip = d.best;
  if (held !== null && held >= 1e6) return ['whale', `Holds ${money(held)}. Makes waves when it moves.`];
  if (liquidated >= 3) return ['cat', `Nine lives. Liquidated ${count(liquidated)} times.`];
  if (!d.complete || d.tx_count / Math.max(1, d.active) >= 150) return ['robot', `${count(d.busiest.count)} transactions in one day. Does it sleep?`];
  if (volume >= 1e4) return ['bull', `${money(volume)} traded on perps. Sees red, charges.`];
  if (flip && flip.got >= flip.cost * 2 && flip.got - flip.cost >= 20 && flip.t - flip.from < 86400) return ['fox', `Turned ${money(flip.cost)} into ${money(flip.got)} ${lasted(flip.t - flip.from).toLowerCase()}`];
  if (d.coins >= 40) return ['magpie', `${count(d.coins)} different coins. Can’t resist a shiny one.`];
  if (age >= 3 * YEAR) return ['owl', `Here since ${new Date(d.first_day * 864e5).getUTCFullYear()}. Seen it all.`];
  if (d.streak >= 14) return ['bee', `${count(d.streak)} days in a row. No days off.`];
  if (d.gap >= 120) return ['bear', `Once slept for ${count(d.gap)} days.`];
  if (d.tx_count < 100 || age < 90) return ['chick', 'Fresh out of the egg.'];
  return ['pigeon', 'Just out here, pecking about.'];
}

/** Null when the wallet has never done anything. `held` is what is in it now, in dollars. */
export function makeCard(d: LapFacts, held: number | null, id: string, name: string): TradeCard | null {
  if (d.tx_count === 0) return null;
  const age = Math.max(1, Math.floor(d.made / 86400) - d.first_day);
  const more = d.complete ? '' : '+';
  const days = (n: number) => `${count(n)}${more} day${n === 1 && !more ? '' : 's'}`;
  const through = Math.floor((1 - d.failed / d.tx_count) * 100);
  const stat = (label: string, value: number, text: string, score: number, open = !d.complete): CardStat => ({ label, value, text, score, open });
  const stats: CardStat[] = [
    { label: 'In the wallet', value: held, text: held === null ? 'Not known' : money(held), score: held === null ? 0 : climb(held, 1e7), open: false },
    stat('Transactions', d.tx_count, `${count(d.tx_count)}${more}`, climb(d.tx_count, 2e4)),
    stat('Age', age, days(age), climb(age, 6 * YEAR)),
    stat('Best streak', d.streak, days(d.streak), climb(d.streak, YEAR)),
    stat('Coins traded', d.coins, `${count(d.coins)}${more}`, climb(d.coins, 300)),
    stat('Went through', through, `${through}%`, Math.min(99, Math.max(1, through)), false),
  ];
  const known = stats.filter((s) => s.value !== null);
  const mean = known.reduce((n, s) => n + s.score, 0) / known.length;
  const [animal, line] = nature(d, held, age);
  const seed = hash(id);
  const extra = EXTRAS[(seed >>> 8) % EXTRAS.length];
  return {
    name, animal, line, stats,
    rarity: RARITIES[[45, 58, 70, 80].filter((at) => mean >= at).length],
    pattern: PATTERNS[seed % PATTERNS.length],
    // a sleeping bear's eyes are shut and a robot's are behind glass
    extra: ANIMALS[animal].shut || (animal === 'robot' && extra !== 'laser') ? '' : extra,
    made: new Date(d.made * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
  };
}

export type Round = 'a' | 'b' | 'draw' | 'unknown';

/** Higher number wins. When the lower one was cut short and might really be higher, nobody wins that round. */
export function playRounds(a: TradeCard, b: TradeCard): Round[] {
  return a.stats.map((x, i) => {
    const y = b.stats[i];
    if (x.value === null || y.value === null) return 'unknown';
    if (x.value === y.value) return x.open || y.open ? 'unknown' : 'draw';
    return (x.value > y.value ? y : x).open ? 'unknown' : x.value > y.value ? 'a' : 'b';
  });
}

export function verdict(a: TradeCard, b: TradeCard, rounds: Round[]): string {
  const [x, y] = ['a', 'b'].map((side) => rounds.filter((r) => r === side).length);
  return x === y ? `A draw, ${x} each` : `${x > y ? a.name : b.name} wins ${Math.max(x, y)}–${Math.min(x, y)}`;
}

export const CARD_W = 750;
export const CARD_H = 1050;
const FRAMES: Record<Rarity, string[]> = {
  Common: ['#8a93a6', '#d3d9e5', '#7b8497', '#b6bece'],
  Uncommon: ['#0c8f59', '#86f2bd', '#0a7a4c', '#3fd391'],
  Rare: ['#1b57f0', '#9ad8ff', '#1440c0', '#5aa2ff'],
  Epic: ['#8b1be0', '#ff9df2', '#5613c2', '#d957ff'],
  Legendary: ['#b87800', '#fff3b8', '#d99a00', '#ffe27a', '#a86a00'],
};

export const cardFonts = () => Promise.all(['400 60px "Archivo Black"', '500 20px "IBM Plex Mono"', '700 24px "Plus Jakarta Sans"'].map((f) => document.fonts.load(f)));

/** One card at 750 x 1050. `t` is seconds since it was turned over: the bars fill, then the animal blinks and bobs. */
export function drawCard(ctx: CanvasRenderingContext2D, card: TradeCard, t: number): void {
  const look = ANIMALS[card.animal];
  const words = look.dark ? '#ffffff' : INK;
  const box = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };
  const say = (text: string, x: number, y: number, font: string, size: number, colour: string, max: number, align: CanvasTextAlign = 'left') => {
    ctx.textAlign = align;
    ctx.fillStyle = colour;
    ctx.font = `${font.replace('?', String(size))}`;
    const wide = ctx.measureText(text).width;
    if (wide > max) ctx.font = font.replace('?', String((size * max) / wide));
    ctx.fillText(text, x, y);
  };
  const HEAVY = '400 ?px "Archivo Black", sans-serif';
  const BODY = '700 ?px "Plus Jakarta Sans", sans-serif';
  const MONO = '500 ?px "IBM Plex Mono", monospace';
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  const metal = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  const stops = [...FRAMES[card.rarity], ...FRAMES[card.rarity]];
  stops.forEach((c, i) => metal.addColorStop(i / (stops.length - 1), c));
  box(0, 0, CARD_W, CARD_H, 46);
  ctx.fillStyle = metal;
  ctx.fill();
  box(24, 24, CARD_W - 48, CARD_H - 48, 28);
  ctx.fillStyle = look.back;
  ctx.fill();

  say(card.name, 52, 90, HEAVY, 42, words, 430);
  say(card.rarity.toUpperCase(), CARD_W - 52, 87, HEAVY, 25, words, 200, 'right');

  ctx.save();
  box(52, 114, 646, 412, 20);
  ctx.clip();
  ctx.translate(375, 320);
  ctx.scale(646 / 470, 646 / 470);
  drawAnimal(ctx, card.animal, card.pattern, card.extra, t);
  ctx.restore();
  box(52, 114, 646, 412, 20);
  ctx.lineWidth = 6;
  ctx.strokeStyle = words;
  ctx.stroke();

  const title = `THE ${card.animal.toUpperCase()}`;
  ctx.font = HEAVY.replace('?', '54');
  const wide = ctx.measureText(title).width + 44;
  ctx.save();
  ctx.translate(76, 540);
  ctx.rotate(-0.035);
  box(0, -40, wide, 74, 12);
  ctx.fillStyle = INK;
  ctx.fill();
  say(title, 22, 17, HEAVY, 54, '#ffffff', 600);
  ctx.restore();
  say(card.line, 54, 622, BODY, 27, words, 642);

  box(52, 648, 646, 334, 20);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  card.stats.forEach((s, i) => {
    const y = 680 + i * 54;
    if (i > 0) {
      ctx.fillStyle = '#e3e6ed';
      ctx.fillRect(74, y - 28, 602, 2);
    }
    say(s.label, 76, y + 9, BODY, 25, '#4a5162', 190);
    const grown = Math.min(1, Math.max(0, (t - 0.5 - i * 0.09) / 0.7));
    box(282, y - 6, 210, 13, 7);
    ctx.fillStyle = '#e3e6ed';
    ctx.fill();
    if (s.score > 0) {
      box(282, y - 6, Math.max(13, 210 * (s.score / 99) * (1 - (1 - grown) ** 3)), 13, 7);
      ctx.fillStyle = look.back;
      ctx.fill();
    }
    say(s.text, 676, y + 10, HEAVY, 27, INK, 172, 'right');
  });
  say('justanotherexplorer.com', 54, 1010, MONO, 18, words, 400);
  say(card.made, 696, 1010, MONO, 18, words, 200, 'right');
  ctx.restore();
}

function save(canvas: HTMLCanvasElement, file: string): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${file.replace(/[^a-z0-9.-]+/gi, '')}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
}

const STILL = 3; // seconds in: bars full, eyes open

export async function downloadCard(card: TradeCard): Promise<void> {
  await cardFonts();
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W * 2;
  canvas.height = CARD_H * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  drawCard(ctx, card, STILL);
  save(canvas, `trading-card-${card.name}`);
}

/** Both cards and the result in one 1600 x 1000 picture. */
export function drawDuel(ctx: CanvasRenderingContext2D, a: TradeCard, b: TradeCard, rounds: Round[]): void {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, 1600, 1000);
  [a, b].forEach((card, side) => {
    ctx.save();
    ctx.translate(side ? 1010 : 40, 44);
    ctx.scale(550 / CARD_W, 550 / CARD_W);
    drawCard(ctx, card, STILL);
    ctx.restore();
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '400 92px "Archivo Black", sans-serif';
  ctx.fillText('VS', 800, 130);
  rounds.forEach((r, i) => {
    const y = 232 + i * 98;
    ctx.fillStyle = '#9aa3b5';
    ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(a.stats[i].label, 800, y);
    ctx.fillStyle = r === 'a' || r === 'b' ? '#34d399' : '#5c6579';
    if (r === 'a' || r === 'b') ctx.fill(new Path2D(r === 'a' ? `M640 ${y - 9}l38-22v44z` : `M960 ${y - 9}l-38-22v44z`));
    else ctx.fillRect(784, y + 16, 32, 6);
  });
  ctx.fillStyle = '#ffffff';
  const words = verdict(a, b, rounds);
  ctx.font = '400 60px "Archivo Black", sans-serif';
  const wide = ctx.measureText(words).width;
  if (wide > 1100) ctx.font = `400 ${(60 * 1100) / wide}px "Archivo Black", sans-serif`;
  ctx.fillText(words, 800, 916);
  ctx.fillStyle = '#9aa3b5';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText('justanotherexplorer.com', 800, 962);
}

export async function downloadDuel(a: TradeCard, b: TradeCard, rounds: Round[]): Promise<void> {
  await cardFonts();
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 1000;
  drawDuel(canvas.getContext('2d')!, a, b, rounds);
  save(canvas, `${a.name}-vs-${b.name}`);
}
