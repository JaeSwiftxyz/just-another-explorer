import type { LapScript, Moment } from './lapScript';

/** Draws the Victory Lap and Walk of Shame films: one 1920x1080 frame for any moment, needing only a canvas and the fonts. */

export const LAP_SECONDS = 15;
export type Film = (ctx: CanvasRenderingContext2D, script: LapScript, time: number, blur?: number) => void;
type Of<K extends Moment['kind']> = Extract<Moment, { kind: K }>;
interface SayOptions {
  font?: string;
  ls?: number;
  align?: CanvasTextAlign;
  a?: number;
  rot?: number;
  s?: number;
  sx?: number;
  line?: number;
  from?: number;
}

/** Each film keeps its own scratch canvases, so a preview and an export can run side by side. */
export function createFilm(): Film {
  const W = 1920, H = 1080, INK = '#08090d', TAU = Math.PI * 2;
  const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), p = (t: number, from: number, len: number) => clamp((t - from) / len), mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const out = (k: number) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k)), inn = (k: number) => k ** 3, io = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2), back = (k: number) => 1 + 3.2 * (k - 1) ** 3 + 2.2 * (k - 1) ** 2;
  const rnd = (a: number, b = 1) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const rgba = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
  const commas = (n: number) => Math.round(n).toLocaleString('en-US');
  const reelAt = (t: number) => 15 * (1 - (1 - p(t, 12.62, 1.43)) ** 2.2); // the ticks in the sound files follow this curve

  // [time, shake px, colour split px]
  const HITS: [number, number, number][] = [[0.31, 5, 3], [0.94, 8, 4], [1.25, 14, 8]];
  for (const s of [2.5, 5, 7.5, 10, 12.5]) for (const [d, a, c] of [[0, 14, 8], [0.3, 26, 16], [0.61, 11, 6], [0.93, 9, 5], [1.24, 7, 3], [1.55, 24, 14], [2.02, 12, 6], [2.17, 8, 4]]) if (!(s === 7.5 && d > 0.7) && !(s === 12.5 && d > 0.7 && d !== 1.55)) HITS.push([s + d, a, c]);
  HITS.push([9.42, 10, 0], [9.66, 40, 24], [14.05, 26, 14]);

  const CUTS = [...HITS.map(([h]) => h), 8.44];
  let c: CanvasRenderingContext2D, now = 0; // the canvas being drawn on, and the frame's own time: rolling numbers change once a frame, never inside its blur
  const face = (size: number, font = 'Archivo Black', ls = -0.035) => { c.font = `${font === 'IBM Plex Mono' ? 500 : font === 'Plus Jakarta Sans' ? 800 : 400} ${size}px "${font}"`; c.letterSpacing = `${ls * size}px`; };
  const wide = (s: string, size = 100) => { face(size); return c.measureText(s).width + size * 0.035; };
  const fit = (s: string, w = 1760, max = 430) => Math.min(max, (w / wide(s)) * 100);
  function say(s: string, x: number, y: number, size: number, color: string, o: SayOptions = {}) { // y is the middle of the capitals
    c.save(); face(size, o.font, o.ls); c.fillStyle = color; c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic'; c.globalAlpha *= o.a ?? 1; c.translate(x, y); if (o.rot) c.rotate(o.rot); if (o.sx || o.s) c.scale(o.sx ?? o.s ?? 1, o.s ?? 1);
    if (o.line) { c.strokeStyle = color; c.lineWidth = o.line; c.strokeText(s, 0, size * 0.35); } else c.fillText(s, 0, size * 0.35); c.restore();
  }
  // lands big to small on a hit
  const slam = (s: string, t: number, at: number, x: number, y: number, size: number, color: string, o: SayOptions = {}) => { if (t < at) return; const k = out(p(t, at, 0.28)); say(s, x, y, size, color, { ...o, s: mix(o.from ?? 1.7, 1, k) * (1 + 0.02 * (t - at)), a: clamp((t - at) * 30 + 0.3) * (o.a ?? 1) }); };
  const box = (x: number, y: number, w: number, h: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const raised = (x: number, y: number, w: number, h: number, r: number, color = '#15181f', d = 7) => { box(x + d, y + d, w, h, r, 'rgba(0,0,0,.55)'); box(x - d * 0.6, y - d * 0.6, w, h, r, 'rgba(255,255,255,.05)'); box(x, y, w, h, r, color); };
  const energy = (t: number) => HITS.reduce((m, [h, a]) => (t >= h && t < h + 0.7 ? Math.max(m, (a / 26) * Math.exp((h - t) * 7)) : m), 0);

  function beams(t: number, col: string, full = false) { // Linear Beam: light shafts that flare on the hits
    c.fillStyle = full ? col : INK; c.fillRect(0, 0, W, H); const e = energy(t);
    const g = c.createRadialGradient(880, 620, 0, 880, 620, 1300); g.addColorStop(0, full ? 'rgba(255,255,255,.22)' : rgba(col, 0.2 + e * 0.14)); g.addColorStop(1, full ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.transform(1, 0, -0.42, 1, 230, 0);
    for (let i = 0; i < 11; i++) { const w = 26 + rnd(i) * 150, x = ((rnd(i, 4) * 2700 + t * (60 + rnd(i, 9) * 260)) % 2700) - 260, b = c.createLinearGradient(x, 0, x + w, 0), a = (0.035 + 0.05 * rnd(i, 2)) * (1 + e * 1.8); b.addColorStop(0, 'rgba(255,255,255,0)'); b.addColorStop(0.5, full ? `rgba(255,255,255,${a * 1.2})` : rgba(i % 3 ? col : '#ffffff', a)); b.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = b; c.fillRect(x, 0, w, H); }
    c.restore();
  }

  /* ── every day of the wallet, one square each ── */
  const COLS = 28, PITCH = 68, CELLS = 448, cell = (i: number) => [10 + (i % COLS) * PITCH, -4 + Math.floor(i / COLS) * PITCH];
  function days(t: number, D: LapScript, lit: (i: number) => number, dim: number, hot = -1) {
    const max = Math.sqrt(Math.max(...D.days));
    Array.from({ length: CELLS }, (_, i) => D.days[i] ?? 0).forEach((n, i) => { const [x, y] = cell(i), k = back(p(t, lit(i), 0.22)); if (t < lit(i)) { box(x, y, 58, 58, 13, `rgba(255,255,255,${0.03 * dim})`); return; } const s = 58 * clamp(k, 0, 1.2), v = n ? 0.2 + 0.8 * Math.min(1, (Math.sqrt(n) / max) * 1.8) : 0, q = x + 29 - s / 2, r = y + 29 - s / 2; box(q + 3, r + 4, s, s, 13, `rgba(0,0,0,${0.4 * dim})`); box(q, r, s, s, 13, n || i === hot ? rgba(D.accent, (i === hot ? 1 : v) * dim) : `rgba(255,255,255,${0.05 * dim})`); });
  }
  function intro(t: number, D: LapScript) {
    const [hot, label] = D.dive, k = p(t, 1.9, 0.6), z = Math.exp(Math.log(46) * k ** 2.4), [x, y] = cell(hot), cx = x + 29, cy = y + 29, f = Math.min(1, io(p(t, 1.88, 0.42)));
    c.fillStyle = INK; c.fillRect(0, 0, W, H); c.save(); c.translate(mix(cx, 960, f), mix(cy, 540, f)); c.scale(z * (1 + t * 0.02), z * (1 + t * 0.02)); c.translate(-cx, -cy);
    days(t, D, (i) => -0.1 + (i / CELLS) * 0.6 + rnd(i) * 0.12, mix(0.42, 1, p(t, 1.8, 0.2)), hot); if (z > 2) say(label, cx, cy, 6.6, INK, { align: 'center', a: p(z, 3, 5), ls: -0.02 }); c.restore();
    const off = inn(p(t, 1.86, 0.2)); if (off >= 1) return; c.save(); c.globalAlpha = 1 - off; c.translate(960, 540); c.scale(1 + off * 1.2, 1 + off * 1.2); c.translate(-960, -540);
    const g = c.createLinearGradient(0, 0, 1700, 0); g.addColorStop(0, 'rgba(8,9,13,.86)'); g.addColorStop(1, 'rgba(8,9,13,.12)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const n = Math.floor(clamp(t / 0.28) * D.name.length); const ns = fit(D.name, 1600, 60); box(80, 118, wide(D.name, ns) + 74, 104, 52, D.accent); say(D.name.slice(0, n) + (t < 0.3 && t % 0.1 < 0.06 ? '|' : ''), 116, 170, ns, INK, { ls: -0.02 });
    const S = D.said, sizes = [fit(S[0], 1500, 170), fit(S[1], 1760, 250), fit(S[2], 1760, 330)]; [0.31, 0.94, 1.25].forEach((a, i) => slam(S[i], t, a, 80, [368, 578, 846][i], sizes[i], i === 2 ? D.accent : '#fff', { from: 1.35 })); c.restore();
  }

  /* ── a line that draws itself, with the camera on its head ── */
  function graph(pts: [number, number][], k: number, D: LapScript, o: { lo?: number; zoom?: number; wide?: number } = {}) {
    const hi = Math.max(...pts.map((q) => q[1])), lo = o.lo ?? 0, X = (q: number[]) => 60 + q[0] * 1800, Y = (q: number[]) => 1000 - ((q[1] - lo) / (hi - lo)) * 860; let i = 0; while (i < pts.length - 1 && pts[i + 1][0] <= k) i++;
    const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)], m = b[0] > a[0] ? (k - a[0]) / (b[0] - a[0]) : 0, head = [k, mix(a[1], b[1], clamp(m))], hx = X(head), hy = Y(head), z = mix(o.zoom ?? 1.7, 1, o.wide ?? 0);
    c.save(); c.translate(mix(1150, 960, o.wide ?? 0), 540); c.scale(z, z); c.translate(-mix(hx, 960, o.wide ?? 0), -mix(hy, 540, o.wide ?? 0));
    c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 2; for (let g = -6; g < 40; g++) { c.beginPath(); c.moveTo(-1200 + g * 120, -900); c.lineTo(-1200 + g * 120, 2000); c.moveTo(-1200, -900 + g * 120); c.lineTo(3400, -900 + g * 120); c.stroke(); }
    c.beginPath(); c.moveTo(X(pts[0]), Y(pts[0])); for (let j = 1; j <= i; j++) c.lineTo(X(pts[j]), Y(pts[j])); c.lineTo(hx, hy); c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = rgba(D.accent, 0.22); c.lineWidth = 34; c.stroke(); c.strokeStyle = D.accent; c.lineWidth = 11; c.stroke();
    c.lineTo(hx, 1010); c.lineTo(X(pts[0]), 1010); c.closePath(); const g = c.createLinearGradient(0, 140, 0, 1010); g.addColorStop(0, rgba(D.accent, 0.42)); g.addColorStop(1, rgba(D.accent, 0)); c.fillStyle = g; c.fill();
    c.beginPath(); c.arc(X(pts[0]), Y(pts[0]), 15, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(hx, hy, 40, 0, TAU); c.fillStyle = rgba(D.accent, 0.35); c.fill(); c.beginPath(); c.arc(hx, hy, 19, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.restore();
  }
  const veil = (a: number) => { c.fillStyle = `rgba(8,9,13,${a})`; c.fillRect(0, 0, W, H); };
  const pill = (s: string, x: number, y: number, size: number, color: string, ink: string) => { box(x, y - size * 0.82, wide(s, size) + size * 1.1, size * 1.64, size * 0.82, color); say(s, x + size * 0.55, y, size, ink); };

  const MOMENT = {
    flip(t: number, s: number, D: LapScript, M: Of<'flip'>) { // bought, sold, how it went, the result
      if (t < s + 0.61) { const b = t >= s + 0.3; beams(t, D.accent, !b); slam(b ? M.b : M.a, t, b ? s + 0.3 : s, 960, 520, fit(M.b.length > M.a.length ? M.b : M.a, 1700, 780), b ? D.accent : INK, { align: 'center', from: 1.5 }); pill(b ? M.bs : M.as, 80, 990, 62, b ? D.accent : INK, b ? INK : D.accent); return; }
      const run = (q: number) => 1 - (1 - p(q, s + 0.61, 0.8)) ** 1.5; beams(t, D.accent); if (M.line) graph(M.line, run(t), D, { zoom: 1.4, wide: io(p(t, s + 1.0, 0.35)) });
      const sec = Math.round(run(now) * M.secs), two = (n: number) => String(Math.floor(n)).padStart(2, '0'), clock = M.secs < 3600 ? `${Math.floor(sec / 60)}:${two(sec % 60)}` : M.secs < 172800 ? `${Math.floor(sec / 3600)}:${two((sec % 3600) / 60)}` : `DAY ${commas(sec / 86400)}`; if (t < s + 1.55) { const falls = M.got < M.cost; if (!M.line) { const v = mix(M.cost, M.got, run(now)); say(`$${v < 20 ? v.toFixed(2) : commas(v)}`, 960, 640, fit(M.a.length > M.b.length ? M.a : M.b, 1500, 560), D.accent, { align: 'center' }); } say(clock, falls ? 1840 : 80, 190, 210, '#fff', { align: falls ? 'right' : 'left' }); return; }
      veil(0.62); const z = fit(M.big, 1760, 620), e = Math.exp(-(t - s - 1.55) * 7); for (let n = 5; n > 0; n--) if (e > 0.02) say(M.big, 960 + n * 120 * e, 430 - n * 40 * e, z, D.accent, { align: 'center', a: 0.16 }); slam(M.big, t, s + 1.55, 960, 430, z, D.accent, { align: 'center', from: 1.9 }); slam(M.small, t, s + 2.02, 960, 850, fit(M.small, 1500, 190), '#fff', { align: 'center', from: 1.3 });
    },
    stack(t: number, s: number, D: LapScript, M: Of<'stack'>) { // the word, then one card for every time it happened
      if (t < s + 0.61) { const b = t >= s + 0.3; beams(t, D.accent, !b); const z = fit(M.word); if (!b) { slam(M.word, t, s, 960, 540, z, INK, { align: 'center', from: 1.5 }); return; } for (let r = -3; r <= 3; r++) say(M.word, 960 + r * 34 * (1 + (t - s) * 1.5) * (r % 2 ? 1 : -1), 540 + r * 218, z, r ? rgba(D.accent, 0.8 - Math.abs(r) * 0.2) : '#fff', { align: 'center', line: r ? 4 : 0 }); return; }
      beams(t, D.accent); const n = M.items.length, on = (i: number) => s + 0.61 + 0.9 * (i / n) ** 0.7, seen = M.items.filter((_, i) => now >= on(i)).length, drift = (t - s) * 18;
      M.items.forEach(([coin, side, usd], i) => { if (t < on(i)) return; const k = out(p(t, on(i), 0.18)), x = 28 + (i % 5) * 376, y = 26 + Math.floor(i / 5) * 131 - drift + 20; c.save(); c.translate(x + 180, y + 57); c.scale(mix(2.2, 1, k), mix(2.2, 1, k)); c.rotate((rnd(i) - 0.5) * 0.05 + (1 - k) * 0.3); raised(-180, -57, 360, 114, 20, t - on(i) < 0.06 ? D.accent : '#1a1d25', 5); say(`${coin} ${side}`, -154, -24, 28, '#8a8f98', { ls: 0 }); say(usd, -154, 22, 48, D.accent); c.restore(); });
      if (t < s + 1.55) { const z = 700, g = c.createRadialGradient(960, 540, 60, 960, 540, 760); g.addColorStop(0, 'rgba(8,9,13,.86)'); g.addColorStop(1, 'rgba(8,9,13,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); say(String(Math.round((seen / n) * M.count)), 960, 540, z, '#fff', { align: 'center', s: 1 + 0.05 * Math.sin(seen * 2) }); return; }
      veil(0.74); slam(M.big, t, s + 1.55, 960, 440, fit(M.big, 1760, 440), D.accent, { align: 'center', from: 2 }); slam(M.small, t, s + 2.02, 960, 800, fit(M.small, 1500, 170), '#fff', { align: 'center', from: 1.3 });
    },
    streak(t: number, s: number, D: LapScript, M: Of<'streak'>) { // a pillar for every win in the run, then the claim
      const n = M.vals.length, W1 = 1800 / n, bar = W1 * 0.87, total = String(M.count), max = Math.sqrt(Math.max(...M.vals, 0.01)), on = (i: number) => s + (i / (n - 1)) * 1.24, seen = M.vals.filter((_, i) => t >= on(i) - 1e-4).length, done = t >= s + 1.55; beams(t, D.accent);
      M.vals.forEach((v, i) => { const x = 60 + i * W1, h = 170 + 350 * (Math.sqrt(v) / max), k = back(p(t, on(i), 0.24)), y = 1120 - h * (t >= on(i) ? k : 0); raised(x, 1010, bar, 200, 16, '#15181f', 6); if (t < on(i)) return; const fresh = Math.exp(-(t - on(i)) * 9); raised(x, y, bar, h + 200, 16, D.accent, 6); if (fresh > 0.02) box(x, y, bar, h + 200, 16, `rgba(255,255,255,${fresh * 0.75})`); say(M.letter, x + bar / 2, y + 56, Math.min(62, bar * 0.66), INK, { align: 'center' }); });
      if (!done) { const f = Math.exp(-(t - on(seen - 1)) * 14); say(String(Math.max(1, Math.round((seen / n) * M.count))), 80, 330, 560, '#fff', { s: 1 + f * 0.12 }); say(M.word, 80 + wide(total, 560) + 40, 452, Math.min(220, fit(M.word, 1720 - wide(total, 560), 220)), D.accent); return; }
      veil(0.66); slam(`${total} ${M.word}`, t, s + 1.55, 960, 380, fit(`${total} ${M.word}`, 1760, 470), '#fff', { align: 'center', from: 1.8 }); slam(M.big, t, s + 2.02, 960, 780, fit(M.big, 1700, 330), D.accent, { align: 'center', from: 1.4 });
    },
    tally(t: number, s: number, D: LapScript, M: Of<'tally'>) { // a big number climbs while the days light up behind it
      if (t < s + 0.61) { const b = t >= s + 0.3; beams(t, D.accent, !b); slam(M.word, t, b ? s + 0.3 : s, 960, 540, fit(M.word, 1760, 480), b ? D.accent : INK, { align: 'center', from: 1.5 }); return; }
      const top = Number(M.n.replace(/\D/g, '')), done = t >= s + 1.55; beams(t, D.accent); c.save(); c.translate(960, 540); c.scale(1.05 + (t - s) * 0.05, 1.05 + (t - s) * 0.05); c.translate(-960, -540); days(t, D, (i) => s + 0.55 + (i / CELLS) * 0.9, done ? 0.4 : 0.75); c.restore();
      veil(done ? 0.35 : 0.2); const z = fit(M.n, 1760, 640); if (!done) { say(commas(top * (1 - (1 - p(now, s + 0.61, 0.9)) ** 2)), 960, 540, z, '#fff', { align: 'center' }); return; }
      slam(M.n, t, s + 1.55, 960, 400, fit(M.n, 1760, 560), D.accent, { align: 'center', from: 1.5 }); slam(M.small, t, s + 2.02, 960, 830, fit(M.small, 1600, 190), '#fff', { align: 'center', from: 1.3 });
    },
  };

  /* ── the receipt ── */
  let sheet: HTMLCanvasElement, sheetFor: LapScript | null = null;
  const PW = 800, PH = 1010;
  function paper(D: LapScript) {
    if (sheetFor === D) return sheet; const was = c; sheet = document.createElement('canvas'); sheet.width = PW * 2; sheet.height = PH * 2; c = sheet.getContext('2d')!; c.scale(2, 2);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(PW, 0); for (let i = 0; i <= 40; i++) c.lineTo(PW - i * 20, i % 2 ? PH - 14 : PH); c.closePath(); c.clip(); c.fillStyle = '#fbf9f2'; c.fillRect(0, 0, PW, PH);
    const mono = { font: 'IBM Plex Mono', ls: -0.02 }, ink = '#23211d', R = D.receipt, rule = (y: number) => { c.strokeStyle = '#8c8678'; c.lineWidth = 3; c.setLineDash([10, 9]); c.beginPath(); c.moveTo(50, y); c.lineTo(PW - 50, y); c.stroke(); c.setLineDash([]); };
    say('JUST ANOTHER EXPLORER', PW / 2, 66, 34, ink, { ...mono, align: 'center' }); say(R.title, PW / 2, 140, fit(R.title, 660, 84), ink, { align: 'center' }); say(`${D.name}   ${D.date}`, PW / 2, 212, Math.min(30, 1100 / `${D.name}   ${D.date}`.length), '#625d52', { ...mono, align: 'center' }); rule(256);
    R.rows.forEach(([a, b], i) => { const y = 312 + i * 66; say(a, 50, y, 36, ink, mono); say(b, PW - 50, y, 40, ink, { ...mono, align: 'right' }); }); rule(698);
    say('TOTAL', 50, 768, 52, ink); say(R.total, PW - 50, 768, 62, ink, { align: 'right' }); for (let i = 0, x = 130; x < 660; i++) { const w = 3 + Math.floor(rnd(i, 8) * 9); if (i % 2 === 0) { c.fillStyle = '#d3cdbf'; c.fillRect(x, 850, w, 74); } x += w + 2; } say('justanotherexplorer.com', PW / 2, 956, 30, ink, { ...mono, align: 'center' }); c = was; sheetFor = D; return sheet;
  }
  function receipt(t: number, D: LapScript) {
    if (t < 8.44) { const w = ['CHECK', 'THE', 'RECEIPTS.'], a = [7.5, 7.8, 8.11], i = t >= a[2] ? 2 : t >= a[1] ? 1 : 0; beams(t, D.accent, i === 1); slam(w[i], t, a[i], 960, 540, fit(w[i], 1760, 640), ['#fff', INK, D.accent][i], { align: 'center', from: 1.6 }); return; }
    const torn = Math.max(0, t - 9.66), P = paper(D), LINES = 20, n = p(t, 8.44, 0.92) * LINES, line = Math.min(LINES, Math.floor(n) + out(clamp((n % 1) * 1.7))), fed = 0.1 + (0.9 * line) / LINES, z = mix(1.75, 0.95, io(p(t, 8.72, 0.62)));
    if (!torn) { c.fillStyle = '#050607'; c.fillRect(0, 0, W, H); const g = c.createRadialGradient(960, 300, 0, 960, 300, 900); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    c.save(); c.translate(960, 80); c.scale(z, z); c.translate(-960, -80 + mix(110, 0, io(p(t, 8.72, 0.62)))); const shiver = t < 9.36 ? Math.sin(t * 260) * 2.2 : 0, up = inn(p(t, 9.66, 0.42)), fall = inn(p(t, 9.66, 0.3));
    c.save(); if (torn) { c.translate(960 + up * 900, 540 + up * 300); c.rotate(0.05 + up * 0.7); c.scale(1 + up * 1.6, 1 + up * 1.6); c.translate(-960, -540); } else { c.beginPath(); c.rect(0, 62, W, 3000); c.clip(); }
    c.drawImage(P, 560 + shiver, 62 - PH * (1 - fed), PW, PH);
    if (t >= 9.36) { const k = p(t, 9.36, 0.07) ** 4, col = D.mode === 'roast' ? '#c3202f' : '#15804f', w = wide(D.receipt.stamp, 96) + 70; c.save(); c.translate(960, 938); c.rotate(-0.06); c.scale(mix(3, 1, k), mix(3, 1, k)); c.globalAlpha = k < 1 ? 0.5 : 0.9; c.strokeStyle = col; c.lineWidth = 11; c.beginPath(); c.roundRect(-w / 2, -74, w, 148, 20); c.stroke(); say(D.receipt.stamp, 0, 0, 96, col, { align: 'center', a: 1 }); c.restore(); }
    c.restore(); c.save(); c.translate(0, -fall * 420); raised(500, 26, 920, 74, 37, '#2b2f38', 8); box(536, 50, 848, 24, 12, '#07080a'); c.restore(); c.restore();
  }

  /* ── four quick ones ── */
  const FACT = [10, 10.61, 11.24, 12.02];
  function facts(t: number, D: LapScript) {
    let i = 0; while (i < 3 && t >= FACT[i + 1]) i++; let F = D.facts[i], s = t < 10 ? 9.66 : FACT[i]; const len = (FACT[i + 1] ?? 12.5) - s, col = D.accent, L = s; beams(t, col, !!F.bg); if (t < 10) return;
    if (F.grid) { c.save(); c.translate(960, 540); c.scale(1.05 + (t - s) * 0.12, 1.05 + (t - s) * 0.12); c.rotate(-0.05); c.translate(-960, -540); days(t, D, (k) => s - 0.1 + (Math.hypot((k % COLS) - 14, Math.floor(k / COLS) - 8) / 16) * 0.34, 0.6); c.restore(); veil(0.3); }
    if (F.steps) { let sum = 0; const all = [0, ...F.steps.map((v) => (sum += v))], lo = Math.min(...all), hi = Math.max(...all), w = W / F.steps.length, k = p(t, s, len * 0.62) * F.steps.length; F.steps.forEach((v, j) => { if (j > k) return; const Y = (q: number) => 980 - ((q - lo) / (hi - lo || 1)) * 880, a = Y(all[j]), b = Y(mix(all[j], all[j + 1], out(clamp(k - j)))); box(j * w + 5, Math.min(a, b), w - 10, Math.max(8, Math.abs(a - b)), 10, F.bg ? 'rgba(8,9,13,.24)' : rgba(v > 0 ? col : '#ffffff', 0.34)); }); }
    if (F.line) { const ys = F.line.map((q) => q[1]), low = Math.min(...ys); graph(F.line, io(p(t, L, len * 0.75)) * 0.4 + p(t, L, len * 0.75) * 0.6, D, { wide: 1, lo: low - (Math.max(...ys) - low) * 0.5 }); veil(0.3); } if (F.was) { if (t < s + 0.31) F = { ...F, ...F.was }; else s += 0.31; }
    const num = /^\d{4}$/.test(F.n) ? null /* a year, not a count */ : F.n.match(/^([^\d]*)([\d,]+)$/), k = out(p(now, s, 0.34)), n = num && !F.was ? num[1] + commas(mix(0.4, 1, k) * +num[2].replace(/,/g, '')) : F.n, z = fit(F.n, 1760, 520);
    slam(n, t, s, 960, 450, z, F.bg ? INK : '#fff', { align: 'center', from: 1.55 }); slam(F.s, t, s + 0.1, 960, 830, fit(F.s, 1700, 150), F.bg ? INK : col, { align: 'center', from: 1.25 });
  }

  /* ── JUST ANOTHER ... ── */
  function reel(t: number, D: LapScript) {
    beams(t, D.accent); const words = D.reel, last = words.length - 1, at = reelAt(t), stop = t >= 14.05, k = out(p(t, 14.05, 0.3)), end = out(p(t, 14.42, 0.4)), Z = 236, STEP = 330, open = out(p(t, 12.5, 0.25));
    slam('JUST ANOTHER', t, 12.5, 80, mix(196, 176, k), fit('JUST ANOTHER', mix(1500, 1240, k), 260), '#fff', { from: 1.35 });
    c.save(); c.beginPath(); c.roundRect(80, 350, 1760, 470 * mix(open, 1, k), 56); if (!stop) { c.fillStyle = '#0d0f14'; c.fill(); } c.clip();
    if (!stop) { for (let i = Math.max(0, Math.floor(at) - 1); i <= Math.min(last, Math.ceil(at) + 1); i++) { const off = i - at, a = clamp(1.15 - Math.abs(off) * 0.8); say(words[i], 140, 585 + off * STEP, Math.min(Z, fit(words[i], 1640, Z)), Math.abs(off) < 0.5 ? D.accent : '#fff', { a, sx: 1, s: 1 - Math.min(0.35, Math.abs(off) * 0.22) }); }
      for (const [y0, y1] of [[350, 480], [820, 690]]) { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(0,0,0,.92)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(80, Math.min(y0, y1), 1760, 130); } }
    c.restore();
    if (!stop) { c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 4; c.beginPath(); c.roundRect(80, 350, 1760, 470 * open, 56); c.stroke(); c.fillStyle = D.accent; for (const [x, d] of [[62, 1], [1858, -1]]) { c.beginPath(); c.moveTo(x - d * 34, 545); c.lineTo(x + d * 34, 585); c.lineTo(x - d * 34, 625); c.fill(); } return; }
    const w = words[last] + '.', z = fit(w, 1760, 460), e = Math.exp(-(t - 14.05) * 6); for (let n = 4; n > 0; n--) if (e > 0.02) say(w, 80, 560 + n * 90 * e * (n % 2 ? 1 : -1), z, D.accent, { a: 0.15 }); slam(w, t, 14.05, 80, 560, z, D.accent, { from: 1.3 });
    c.save(); c.globalAlpha = end; c.translate((1 - end) * -160, 0); box(80, 868, 112, 112, 28, '#10b981'); say('J', 136, 922, 84, '#04231a', { font: 'Plus Jakarta Sans', align: 'center', ls: 0 }); say('justanotherexplorer.com', 222, 924, 78, '#fff'); c.restore(); c.save(); c.globalAlpha = end; const es = fit(D.name, 420, 52), nw = wide(D.name, es) + 60; box(1840 - nw, 880, nw, 88, 44, D.accent); say(D.name, 1870 - nw, 924, es, INK); c.restore();
  }

  function moment(t: number, s: number, D: LapScript, M: Moment) {
    if (M.kind === 'flip') MOMENT.flip(t, s, D, M);
    else if (M.kind === 'streak') MOMENT.streak(t, s, D, M);
    else if (M.kind === 'stack') MOMENT.stack(t, s, D, M);
    else MOMENT.tally(t, s, D, M);
  }
  function scene(t: number, D: LapScript) {
    if (t < 2.5) intro(t, D); else if (t < 5) moment(t, 2.5, D, D.one); else if (t < 7.5) moment(t, 5, D, D.two); else if (t < 9.66) receipt(t, D); else if (t < 12.5) { facts(t, D); if (t < 10.1) receipt(t, D); } else reel(t, D);
  }
  const spare = [0, 1, 2].map(() => Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { alpha: false })!);
  const SHUTTER = 1 / 120;
  // each frame is a few moments averaged, which is real motion blur
  return (ctx, D, time, blur = 3) => {
    ctx.save(); ctx.setTransform(ctx.canvas.width / W, 0, 0, ctx.canvas.height / H, 0, 0);
    const [a, b, d] = spare; let split = 0; now = time; HITS.forEach(([h, , s]) => { if (time >= h && time < h + 0.4) split = Math.max(split, s * Math.exp((h - time) * 15)); });
    for (let n = 0; n < blur; n++) {
      const t = clamp(time + (n / blur) * SHUTTER, 0, 14.9999); if (n && CUTS.some((h) => h > time && h <= t)) continue; // a cut never smears into the next shot
      c = a; c.globalAlpha = 1; let x = 0, y = 0, r = 0, punch = 0; HITS.forEach(([h, s], i) => { const q = t - h; if (q < 0 || q > 0.6) return; const k = Math.exp(-q * 13); x += s * k * Math.cos(q * 92 + i * 1.9); y += s * k * 0.8 * Math.sin(q * 81 + i * 2.7 + 1); r += s * 0.0003 * k * Math.cos(q * 60 + i); punch += s * 0.0016 * Math.exp(-q * 9); });
      c.fillStyle = INK; c.fillRect(0, 0, W, H); c.save(); c.translate(960 + x, 540 + y); c.rotate(r); c.scale(1.012 + punch, 1.012 + punch); c.translate(-960, -540); scene(t, D); c.restore(); b.globalAlpha = 1 / (n + 1); b.drawImage(a.canvas, 0, 0);
    }
    b.globalAlpha = 1; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (split > 0.6) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ([['#ff0000', split], ['#00ff00', 0], ['#0000ff', -split]] as const).forEach(([col, dx]) => { d.globalCompositeOperation = 'source-over'; d.drawImage(b.canvas, dx, 0); d.globalCompositeOperation = 'multiply'; d.fillStyle = col; d.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(d.canvas, 0, 0); }); ctx.globalCompositeOperation = 'source-over'; } else ctx.drawImage(b.canvas, 0, 0);
    const v = ctx.createRadialGradient(960, 500, 620, 960, 540, 1240); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.34)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H); ctx.restore();
  };
}
