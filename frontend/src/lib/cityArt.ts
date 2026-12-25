import { ANIMALS, pen } from './cardArt';
import { BUS_W, DOORS, GROUND, HEIGHT, LIMO_W, PLACE_INFO, PLACES, type Bus, type City, type Limo, type Person, type Place, type Sky } from './city';

/** Draws Solana City. World units: 640 tall, buildings stand on 432, the road runs along the bottom. */

type Ctx = CanvasRenderingContext2D;
export interface Scene {
  night: boolean;
  sky: Sky;
  /** what the plane's banner says */
  banner: string;
  /** left edge of the view, in world units, and how much of the world fits */
  left: number;
  wide: number;
  picked: Person | null;
}

const HEAVY = '"Archivo Black", sans-serif';
const INK = '#12141a';

const rect = (ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, r = 0) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
};
const say = (ctx: Ctx, text: string, x: number, y: number, size: number, fill: string, font = HEAVY, align: CanvasTextAlign = 'center', max?: number) => {
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, max);
};

/** Windows in rows; at night most are lit, and a few flick on and off. */
function windows(ctx: Ctx, s: Scene, t: number, x: number, y: number, cols: number, rows: number, w: number, h: number, gx: number, gy: number, day: string, r = 2) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const n = (i * 7 + j * 13 + Math.floor(x)) % 11;
    const lit = s.night && (n > 3 || (n === 2 && Math.floor(t / 3 + i) % 2 === 0));
    rect(ctx, x + i * (w + gx), y + j * (h + gy), w, h, lit ? '#ffdf8a' : s.night ? '#1c2436' : day, r);
  }
}

function sign(ctx: Ctx, x: number, y: number, text: string, back: string, ink: string, night: boolean, w = 200) {
  ctx.save();
  if (night) {
    ctx.shadowColor = back;
    ctx.shadowBlur = 22;
  }
  rect(ctx, x - w / 2, y - 21, w, 42, back, 8);
  ctx.restore();
  say(ctx, text, x, y + 8, 21, ink, HEAVY, 'center', w - 20);
}

function door(ctx: Ctx, x: number, colour: string, night: boolean, w = 54, h = 66) {
  rect(ctx, x - w / 2 - 6, GROUND - h - 6, w + 12, h + 6, colour, 5);
  rect(ctx, x - w / 2, GROUND - h, w, h, night ? '#ffd978' : '#2b3142', 3);
  rect(ctx, x - 1, GROUND - h, 2, h, colour);
}

const BUILD: Record<Place, (ctx: Ctx, s: Scene, t: number, x: number) => void> = {
  meme: (ctx, s, t, x) => {
    const { p, c, l } = pen(ctx, t);
    // a rocket on its stand, for all the launches
    const lift = (t % 14) / 14;
    const up = lift > 0.72 ? ((lift - 0.72) / 0.28) ** 2 * 520 : 0;
    l(`M${x + 178} ${GROUND}V262M${x + 178} 330H${x + 158}M${x + 178} 380H${x + 158}`, s.night ? '#3b4560' : '#7b879e', 9);
    ctx.save();
    ctx.translate(x + 138, 400 - up);
    if (up > 0) p(`M-13 22Q0 ${70 + Math.sin(t * 40) * 12} 13 22Z`, '#ffb020');
    p('M-20 22L-34 40L-20 -6ZM20 22L34 40L20-6Z', '#ff5a5f');
    p('M0-86Q26-52 20 22H-20Q-26-52 0-86Z', '#ffffff');
    p('M0-86Q15-68 19-44H-19Q-15-68 0-86Z', '#ff5a5f');
    c(0, -20, 10, '#3f7cf4');
    ctx.restore();
    const [a, b] = ['#22c55e', '#f7fff9'];
    rect(ctx, x - 150, 300, 246, GROUND - 300, s.night ? '#0f5a2e' : '#eafbef');
    for (let i = 0; i < 6; i++) rect(ctx, x - 150 + i * 41, 300, 20, GROUND - 300, s.night ? '#0b4322' : '#a7e8bd');
    p(`M${x - 172} 306L${x - 27} 178L${x + 118} 306Z`, a);
    p(`M${x - 112} 306L${x - 27} 178L${x - 66} 306ZM${x - 20} 306L${x - 27} 178L${x + 28} 306ZM${x + 74} 306L${x - 27} 178L${x + 118} 306Z`, b);
    for (let i = 0; i < 8; i++) c(x - 154 + i * 36.500, 306, 18.500, i % 2 ? b : a);
    l(`M${x - 27} 178V146`, INK, 5);
    const wave = Math.sin(t * 5) * 5;
    p(`M${x - 27} 146Q${x - 5} ${140 + wave} ${x + 18} ${152 + wave}Q${x - 5} ${158 - wave} ${x - 27} 166Z`, '#ff8fb8');
    door(ctx, x, '#ff8fb8', s.night, 72, 74);
    sign(ctx, x - 27, 256, 'MEME MARKET', '#ff4f93', '#ffffff', s.night, 206);
  },
  swap: (ctx, s, t, x) => {
    const { p } = pen(ctx, t);
    const [stone, shade] = s.night ? ['#7686ab', '#4c5a7c'] : ['#eef2fa', '#cfd8e8'];
    rect(ctx, x - 160, 250, 320, GROUND - 250, shade);
    p(`M${x - 182} 240L${x} 150L${x + 182} 240Z`, stone);
    p(`M${x - 124} 230L${x} 170L${x + 124} 230Z`, shade);
    rect(ctx, x - 176, 238, 352, 17, stone);
    // the ticker board
    rect(ctx, x - 160, 262, 320, 34, INK);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 156, 262, 312, 34);
    ctx.clip();
    const words = `${s.banner}   ·   `;
    ctx.font = '500 21px "IBM Plex Mono", monospace';
    const long = ctx.measureText(words).width;
    for (let i = 0; i < 3; i++) say(ctx, words, x - 156 - ((t * 45) % long) + i * long, 286, 21, '#34f5a1', '"IBM Plex Mono", monospace', 'left');
    ctx.restore();
    for (const dx of [-142, -96, 66, 112]) {
      rect(ctx, x + dx, 304, 30, GROUND - 312, stone, 3);
      rect(ctx, x + dx - 5, 298, 40, 10, stone, 2);
      rect(ctx, x + dx + 20, 308, 6, GROUND - 316, shade);
    }
    rect(ctx, x - 172, GROUND - 9, 344, 9, stone);
    door(ctx, x, '#8b6cf0', s.night, 66, 76);
    sign(ctx, x, 212, 'THE EXCHANGE', '#7c4dff', '#ffffff', s.night, 208);
  },
  casino: (ctx, s, t, x) => {
    const { p, c, l } = pen(ctx, t);
    rect(ctx, x - 150, 226, 300, GROUND - 226, '#a1122f', 14);
    rect(ctx, x - 150, 226, 300, 60, '#7d0b22', 14);
    for (const dx of [-126, 78]) rect(ctx, x + dx, 316, 48, GROUND - 316, '#7d0b22', 24);
    windows(ctx, s, t, x - 120, 326, 1, 2, 36, 30, 0, 12, '#ffcf5c', 6);
    windows(ctx, s, t, x + 84, 326, 1, 2, 36, 30, 0, 12, '#ffcf5c', 6);
    // dice that never settle
    ctx.save();
    ctx.translate(x + 84, 196);
    ctx.rotate(Math.sin(t * 1.3) * 0.16 + 0.2);
    rect(ctx, -29, -29, 58, 58, '#ffffff', 11);
    for (const [a, b] of [[-14, -14], [14, 14], [0, 0], [14, -14], [-14, 14]]) c(a, b, 5.500, '#a1122f');
    ctx.restore();
    ctx.save();
    ctx.translate(x - 80, 200);
    ctx.rotate(Math.sin(t * 1.1 + 1) * 0.16 - 0.18);
    p('M0-34C13-14 32-6 27 12C22 26 7 22 4 12Q5 26 14 32H-14Q-5 26-4 12C-7 22-22 26-27 12C-32-6-13-14 0-34Z', s.night ? '#ffffff' : INK);
    ctx.restore();
    // chasing bulbs round the sign
    for (let i = 0; i < 26; i++) {
      const along = i < 13;
      const on = (i + Math.floor(t * 6)) % 3 === 0;
      c(x - 126 + (i % 13) * 21, along ? 232 : 284, 5, on ? '#fff3b8' : '#c98a1e');
    }
    say(ctx, 'THE CASINO', x, 269, 30, '#ffd23f');
    door(ctx, x, '#ffd23f', s.night, 70, 80);
    l(`M${x - 48} ${GROUND - 92}Q${x} ${GROUND - 128} ${x + 48} ${GROUND - 92}`, '#ffd23f', 9);
  },
  post: (ctx, s, t, x) => {
    const { p, c, l } = pen(ctx, t);
    rect(ctx, x - 135, 262, 270, GROUND - 262, s.night ? '#6b3524' : '#c8643f');
    ctx.globalAlpha = 0.16;
    for (let j = 0; j < 11; j++) for (let i = 0; i < 9; i++) rect(ctx, x - 132 + i * 30 + (j % 2 ? 14 : 0) - (i === 8 ? 8 : 0), 268 + j * 15, 24, 9, '#ffffff', 2);
    ctx.globalAlpha = 1;
    rect(ctx, x - 146, 248, 292, 18, s.night ? '#dfe4f0' : '#ffffff', 3);
    windows(ctx, s, t, x - 112, 330, 1, 1, 54, 48, 0, 0, '#cfeaff', 4);
    windows(ctx, s, t, x + 58, 330, 1, 1, 54, 48, 0, 0, '#cfeaff', 4);
    for (const dx of [-118, 52]) for (let i = 0; i < 6; i++) p(`M${x + dx + i * 11} 318h11v13q-5.500 6-11 0Z`, i % 2 ? '#ffffff' : '#e11d2e');
    door(ctx, x, '#ffffff', s.night, 52, 70);
    // an envelope on the roof, with wings
    const y = 208 + Math.sin(t * 2) * 5;
    const flap = Math.sin(t * 9) * 10;
    p(`M${x - 38} ${y - 4}Q${x - 74} ${y - 34 - flap} ${x - 86} ${y - 8 - flap}Q${x - 66} ${y + 6} ${x - 38} ${y + 10}ZM${x + 38} ${y - 4}Q${x + 74} ${y - 34 - flap} ${x + 86} ${y - 8 - flap}Q${x + 66} ${y + 6} ${x + 38} ${y + 10}Z`, '#8ec5ff');
    rect(ctx, x - 40, y - 26, 80, 54, '#ffffff', 5);
    l(`M${x - 38} ${y - 22}L${x} ${y + 6}L${x + 38} ${y - 22}`, '#9aa6bf', 5);
    // a proper red pillar box
    rect(ctx, x + 146, GROUND - 58, 32, 58, '#d81324', 4);
    p(`M${x + 142} ${GROUND - 56}Q${x + 162} ${GROUND - 78} ${x + 182} ${GROUND - 56}Z`, '#d81324');
    rect(ctx, x + 152, GROUND - 46, 20, 5, INK, 2);
    c(x + 162, GROUND - 28, 5, '#ffd9dc');
    sign(ctx, x, 290, 'POST OFFICE', '#d81324', '#ffffff', s.night, 190);
  },
  bank: (ctx, s, t, x) => {
    const { p, c, l } = pen(ctx, t);
    const [wall, trim] = s.night ? ['#2f6f63', '#23564c'] : ['#bfe8dc', '#7fc8b5'];
    rect(ctx, x - 140, 270, 280, GROUND - 270, wall);
    p(`M${x - 84} 270Q${x - 84} 176 ${x} 176Q${x + 84} 176 ${x + 84} 270Z`, trim);
    l(`M${x} 176V148`, trim, 8);
    c(x, 142, 11, '#ffd23f');
    rect(ctx, x - 152, 262, 304, 16, trim, 3);
    // the vault door, turning
    ctx.save();
    ctx.translate(x - 92, 372);
    c(0, 0, 36, trim);
    c(0, 0, 28, s.night ? '#93a4c4' : '#e9eef6');
    ctx.rotate(t * 0.7);
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      l('M0 0V-19', '#4a5878', 6);
      c(0, -19, 5, '#4a5878');
    }
    ctx.restore();
    // coins stacking up and starting again
    const pile = Math.floor(t * 1.5) % 7;
    for (let i = 0; i <= pile; i++) {
      pen(ctx, t).e(x + 92, GROUND - 8 - i * 11, 24, 8, '#d98e04');
      pen(ctx, t).e(x + 92, GROUND - 11 - i * 11, 24, 8, '#ffd23f');
    }
    door(ctx, x, trim, s.night, 58, 76);
    sign(ctx, x, 304, 'THE BANK', '#0f9d7a', '#ffffff', s.night, 170);
  },
  arcade: (ctx, s, t, x) => {
    const { p } = pen(ctx, t);
    rect(ctx, x - 145, 236, 290, GROUND - 236, s.night ? '#2a1a5e' : '#5b3cc4', 10);
    rect(ctx, x - 145, 236, 290, 12, '#ff4fd8', 6);
    // a little invader marching on the roof
    const px = ['0010000100', '0001001000', '0011111100', '0110110110', '1111111111', '1011111101', Math.floor(t * 2) % 2 ? '1010000101' : '0100000010', '0001101100'];
    const at = x - 45 + Math.sin(t * 0.8) * 50;
    px.forEach((row, j) => [...row].forEach((v, i) => v === '1' && rect(ctx, at + i * 9, 158 + j * 9, 9.500, 9.500, s.night ? '#7dfff0' : '#12b8a6')));
    for (let i = 0; i < 2; i++) {
      const cx = x - 98 + i * 196;
      rect(ctx, cx - 26, 336, 52, 96, '#12141a', 6);
      rect(ctx, cx - 19, 344, 38, 32, ['#ff4fd8', '#7dfff0', '#ffd23f'][Math.floor(t * 1.5 + i) % 3], 3);
      p(`M${cx - 22} 386H${cx + 22}V396H${cx - 22}Z`, '#ff5a5f');
    }
    door(ctx, x, '#ff4fd8', s.night, 62, 78);
    sign(ctx, x, 290, 'THE ARCADE', '#ff2fc4', '#ffffff', s.night, 206);
  },
  works: (ctx, s, t, x) => {
    const { p, c } = pen(ctx, t);
    const [wall, roof] = s.night ? ['#4c4338', '#352e26'] : ['#e8b878', '#b97f3c'];
    for (const [dx, top] of [[-104, 176], [-54, 204]]) {
      rect(ctx, x + dx, top, 28, 120, roof, 3);
      for (let i = 0; i < 4; i++) {
        const k = (t * 0.32 + i / 4 + dx / 100) % 1;
        const go = k < 0 ? k + 1 : k;
        ctx.globalAlpha = (1 - go) * 0.75;
        c(x + dx + 14 + go * 34, top - 8 - go * 78, 9 + go * 17, s.night ? '#7b879e' : '#ffffff');
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 4; i++) p(`M${x - 160 + i * 80} 292V240L${x - 80 + i * 80} 292Z`, roof);
    rect(ctx, x - 160, 290, 320, GROUND - 290, wall);
    windows(ctx, s, t, x - 142, 346, 2, 2, 34, 26, 8, 10, '#fff6df', 3);
    windows(ctx, s, t, x + 66, 346, 2, 2, 34, 26, 8, 10, '#fff6df', 3);
    door(ctx, x, roof, s.night, 74, 78);
    // a cog, always turning
    ctx.save();
    ctx.translate(x + 118, 232);
    ctx.rotate(t * 0.6);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      rect(ctx, -7, -40, 14, 16, '#7b879e', 2);
    }
    c(0, 0, 29, '#7b879e');
    c(0, 0, 11, s.night ? '#232a3f' : '#dfeeff');
    ctx.restore();
    sign(ctx, x, 316, 'WORKSHOPS', '#e06a00', '#ffffff', s.night, 190);
  },
};

const SKIN = ['#ffd8b5', '#f0b98d', '#c98a5a', '#8a5a3a', '#5f3a24'];
const SHIRT = ['#3f7cf4', '#ff5a5f', '#22c55e', '#ffd23f', '#8b6cf0', '#ff8a1f', '#22c3b5', '#ff4f93', '#e9eef6'];
const HAIR = ['#2b1a12', '#12141a', '#a5662c', '#e0b050', '#c8cfdb', '#b3322a'];

function person(ctx: Ctx, m: Person, t: number, picked: boolean): void {
  const { c, l } = pen(ctx, t);
  const { seed } = m;
  const spent = t - m.since;
  const moving = m.state === 'walk' || m.state === 'off';
  const stride = moving ? Math.sin(t * (m.state === 'off' ? 6 : 11) + seed) : 0;
  const sad = m.state === 'no' || m.state === 'off';
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.globalAlpha = m.state === 'in' ? Math.max(0, 1 - spent / 0.4) : m.state === 'off' ? Math.min(1, Math.max(0, (5 - spent) / 1.2)) : 1;
  if (picked) {
    pen(ctx, t).e(0, 0, 19, 7, '#34f5a1');
    l('M0-66V-54M-6-59L0-52L6-59', '#34f5a1', 4);
  } else pen(ctx, t).e(0, 1, 11, 3.500, 'rgba(0,0,0,.2)');
  const bob = Math.abs(stride) * -1.500;
  const lean = sad ? 3 * m.way : 0;
  const trousers = ['#232a3f', '#3b4560', '#5a4632', '#12141a'][seed % 4];
  l(`M-3 ${-13 + bob}L${-3 + stride * 6} -1M3 ${-13 + bob}L${3 - stride * 6} -1`, trousers, 5);
  const shirt = SHIRT[(seed >>> 3) % SHIRT.length];
  rect(ctx, -7.500, -29 + bob, 15, 18, shirt, 6);
  l(`M-6 ${-25 + bob}L${-8 - stride * 5} ${-15 + bob}M6 ${-25 + bob}L${8 + stride * 5} ${-15 + bob}`, shirt, 4.500);
  c(lean, -35 + bob + (sad ? 2 : 0), 7, SKIN[(seed >>> 7) % SKIN.length]);
  const hair = HAIR[(seed >>> 10) % HAIR.length];
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(lean, -36.500 + bob + (sad ? 2 : 0), 7.300, Math.PI, 0);
  ctx.fill();
  if ((seed >>> 13) % 3 === 0) rect(ctx, lean - 8.500, -39 + bob, 17, 3, hair, 1.500);
  if ((seed >>> 13) % 5 === 1) rect(ctx, 6 * m.way - 4, -17 + bob, 9, 10, '#8a5a3a', 2);
  if (m.state === 'no') {
    const pop = Math.min(1, spent / 0.18);
    ctx.translate(0, -58);
    ctx.scale(pop, pop);
    c(0, 0, 11, '#ff2f43');
    l('M-4.500-4.500L4.500 4.500M4.500-4.500L-4.500 4.500', '#ffffff', 3.500);
  } else if (m.state === 'off' && spent < 2.500) {
    l(`M-6 ${-52 - spent * 3}q3-5 6 0t6 0`, '#8b97b0', 2.500);
  }
  ctx.restore();
}

function bus(ctx: Ctx, b: Bus, s: Scene, t: number): void {
  const { c } = pen(ctx, t);
  ctx.save();
  ctx.translate(b.x, 560 + Math.sin(t * 9 + b.block.slot) * 0.9);
  rect(ctx, 8, -6, BUS_W - 14, 9, 'rgba(0,0,0,.28)', 5);
  rect(ctx, 0, -132, BUS_W, 122, '#d81324', 13);
  rect(ctx, 0, -76, BUS_W, 5, '#f7e9c8');
  rect(ctx, 0, -28, BUS_W, 18, '#a80d1b', 6);
  const glass = s.night ? '#ffe7a3' : '#bfe3ff';
  for (let i = 0; i < 6; i++) rect(ctx, 14 + i * 33, -122, 27, 24, glass, 4);
  for (let i = 0; i < 3; i++) rect(ctx, 66 + i * 38, -66, 32, 30, glass, 4);
  // the more people still to get off, the fuller it looks
  const left = b.queue.length;
  for (let i = 0; i < Math.min(9, Math.ceil(left / 5)); i++) {
    const up = i < 6;
    const hx = up ? 27 + i * 33 : 82 + (i - 6) * 38;
    c(hx, up ? -104 : -43, 6, SKIN[(b.block.slot + i) % SKIN.length]);
    rect(ctx, hx - 7, up ? -100 : -38, 14, up ? 2 : 2, SHIRT[(b.block.slot + i * 3) % SHIRT.length]);
  }
  // open platform at the back, driver at the front
  rect(ctx, 12, -68, 42, 54, '#5e0710', 5);
  rect(ctx, 46, -68, 4, 54, '#ffd23f');
  rect(ctx, BUS_W - 46, -66, 38, 32, s.night ? '#ffe7a3' : '#bfe3ff', 5);
  c(BUS_W - 25, -46, 7, '#c98a5a');
  rect(ctx, BUS_W - 33, -56, 17, 5, '#1f2a44', 2);
  rect(ctx, 14, -96, BUS_W - 28, 19, INK, 3);
  say(ctx, `BLOCK ${b.block.slot.toLocaleString('en-US')}`, BUS_W / 2, -81.500, 14, '#ffc933', '"IBM Plex Mono", monospace', 'center', BUS_W - 40);
  say(ctx, `${b.block.total} on board`, 122, -14.500, 12, '#ffffff', '"Plus Jakarta Sans", sans-serif');
  rect(ctx, BUS_W - 6, -26, 7, 9, s.night ? '#fff6cf' : '#ffe27a', 3);
  for (const wx of [50, BUS_W - 46]) {
    c(wx, -9, 15, INK);
    c(wx, -9, 6.500, '#9aa6bf');
  }
  if (s.night) {
    const beam = ctx.createLinearGradient(BUS_W, 0, BUS_W + 130, 0);
    beam.addColorStop(0, 'rgba(255,240,180,.42)');
    beam.addColorStop(1, 'rgba(255,240,180,0)');
    pen(ctx, t).p(`M${BUS_W} -24L${BUS_W + 130} -44V12L${BUS_W} -16Z`, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam;
    ctx.fill(new Path2D(`M${BUS_W} -24L${BUS_W + 130} -44V12L${BUS_W} -16Z`));
  }
  ctx.restore();
}

function limo(ctx: Ctx, m: Limo, s: Scene, t: number): void {
  const { c, p } = pen(ctx, t);
  ctx.save();
  ctx.translate(m.x, 608 + Math.sin(t * 7) * 0.7);
  // a whale standing up through the sunroof, in a spotlight after dark
  if (s.night) c(134, -58, 30, '#8ec5ff');
  ctx.save();
  ctx.translate(134, -58);
  ctx.scale(0.17, 0.17);
  ctx.beginPath();
  ctx.rect(-240, -200, 480, 300);
  ctx.clip();
  ANIMALS.whale.draw(pen(ctx, t));
  c(-112, 22, 18, '#ffffff');
  c(-112, 22, 13, INK);
  ctx.restore();
  rect(ctx, 6, -6, LIMO_W - 12, 8, 'rgba(0,0,0,.3)', 4);
  const body = s.night ? '#f4f6fb' : '#1a1e29';
  p(`M34-26L56-46H200Q212-46 218-26Z`, body);
  rect(ctx, 0, -30, LIMO_W, 24, body, 10);
  rect(ctx, 60, -42, 38, 13, '#8ec5ff', 3);
  rect(ctx, 104, -42, 44, 13, '#8ec5ff', 3);
  rect(ctx, 154, -42, 44, 13, '#8ec5ff', 3);
  rect(ctx, 0, -20, LIMO_W, 3, '#ffd23f');
  for (const wx of [40, LIMO_W - 42]) {
    c(wx, -5, 13, INK);
    c(wx, -5, 6, '#ffd23f');
  }
  ctx.font = `17px ${HEAVY}`;
  const w = ctx.measureText(m.lift.label).width + 26;
  rect(ctx, LIMO_W / 2 - w / 2 + 6, -110, w, 28, '#ffd23f', 14);
  say(ctx, m.lift.label, LIMO_W / 2 + 6, -90, 17, INK);
  ctx.restore();
}

function backdrop(ctx: Ctx, s: Scene, t: number): void {
  const { c, l } = pen(ctx, t);
  const wet = s.sky === 'rain' || s.sky === 'storm';
  const air = ctx.createLinearGradient(0, 0, 0, GROUND);
  const [top, low] = s.night ? (wet ? ['#0b0f1c', '#25304a'] : ['#0a1030', '#4a2f78']) : wet ? ['#7f93ad', '#c4d0dc'] : s.sky === 'cloudy' ? ['#5fb1ea', '#d3ecfb'] : ['#2f9bf0', '#c9efff'];
  air.addColorStop(0, top);
  air.addColorStop(1, low);
  ctx.fillStyle = air;
  ctx.fillRect(s.left, 0, s.wide, GROUND);
  const far = s.left * 0.75; // things a long way off move less
  if (s.night) {
    for (let i = 0; i < 90; i++) {
      const x = s.left + ((i * 197) % Math.max(1, Math.ceil(s.wide)));
      ctx.globalAlpha = (wet ? 0.15 : 0.85) * (0.5 + 0.5 * Math.sin(t * 1.5 + i));
      c(x, (i * 89) % 230, i % 7 ? 1.300 : 2.300, '#ffffff');
    }
    ctx.globalAlpha = 1;
    const mx = s.left + s.wide * 0.82;
    if (!wet) pen(ctx, t).p(`M${mx + 8} 48A34 34 0 1 0 ${mx + 34} 92A27 27 0 1 1 ${mx + 8} 48Z`, '#fdf3c9');
  } else if (!wet) {
    const sun = [s.left + s.wide * 0.84, 84] as const;
    ctx.globalAlpha = 0.25;
    c(...sun, 58 + Math.sin(t) * 3, '#fff3a8');
    ctx.globalAlpha = 1;
    c(...sun, 38, '#ffd93b');
  }
  // far towers, then nearer ones
  for (const [shift, base, colour, step] of [[far, 250, s.night ? '#1d2348' : '#a9d3ec', 74], [s.left * 0.5, 306, s.night ? '#252d57' : '#8fc1df', 96]] as const) {
    ctx.save();
    if (wet && !s.night) ctx.globalAlpha = 0.45;
    const first = Math.floor((s.left - shift) / step) - 1;
    for (let i = first; i < first + s.wide / step + 3; i++) {
      const n = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const h = 60 + n * 150;
      const x = i * step + shift;
      rect(ctx, x, base + 60 - h, step - 10, GROUND - base - 60 + h, colour, 3);
      if (n > 0.7) l(`M${x + step / 2 - 5} ${base + 60 - h}v-26`, colour, 4);
      if (s.night) for (let k = 0; k < 7; k++) if ((i * 5 + k * 3) % 4 === 0) rect(ctx, x + 10 + ((k * 17) % (step - 34)), base + 74 - h + k * 20, 6, 8, '#ffdf8a');
    }
    ctx.restore();
  }
  const clouds = s.sky === 'clear' ? 2 : s.sky === 'cloudy' ? 6 : 10;
  const span = s.wide + 400;
  for (let i = 0; i < clouds; i++) {
    const x = s.left - 200 + ((i * 337 + t * (7 + (i % 3) * 4)) % span);
    const y = 50 + ((i * 53) % 110);
    ctx.globalAlpha = s.night ? 0.3 : wet ? 0.8 : 0.95;
    const tone = s.night ? '#7b86ad' : wet ? '#8d9bb0' : '#ffffff';
    c(x, y, 24, tone);
    c(x + 28, y - 13, 32, tone);
    c(x + 62, y - 2, 26, tone);
    rect(ctx, x - 22, y - 2, 108, 26, tone, 13);
  }
  ctx.globalAlpha = 1;
}

function plane(ctx: Ctx, s: Scene, t: number): void {
  const { p, c, l } = pen(ctx, t);
  ctx.font = `22px ${HEAVY}`;
  const w = ctx.measureText(s.banner).width + 44;
  const run = s.wide + w + 260;
  const x = s.left + s.wide + 80 - ((t * 62 + run * 0.72) % run);
  const y = 108 + Math.sin(t * 0.9) * 8;
  ctx.save();
  ctx.translate(x, y);
  p('M0 0Q-6-15 14-17L58-15L84-36H98L92-7Q92 8 70 9H18Q4 9 0 0Z', '#ff5a5f');
  p('M32-4L70 22H86L62-6Z', '#c7353b');
  rect(ctx, 14, -14, 17, 9, '#cdeaff', 3);
  ctx.globalAlpha = 0.6;
  rect(ctx, -5, -22 + Math.abs(Math.sin(t * 30)) * 14, 4, 40 - Math.abs(Math.sin(t * 30)) * 28, '#dfe6ff', 2);
  ctx.globalAlpha = 1;
  l('M92-4L128-2', '#5c6579', 2.500);
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) ctx.lineTo(128 + (i / 24) * w, -23 + Math.sin(t * 4 - i * 0.5) * 3);
  for (let i = 24; i >= 0; i--) ctx.lineTo(128 + (i / 24) * w, 21 + Math.sin(t * 4 - i * 0.5) * 3);
  ctx.closePath();
  ctx.fillStyle = '#fffdf5';
  ctx.fill();
  say(ctx, s.banner, 128 + w / 2, 7, 22, INK);
  c(128, -1, 4, '#5c6579');
  ctx.restore();
}

function street(ctx: Ctx, s: Scene, t: number): void {
  const { c, p, l } = pen(ctx, t);
  const [path, line, kerb, road, dash] = s.night ? ['#3a4159', '#333a50', '#5b6480', '#1b1f2c', '#59627c'] : ['#dcd6c8', '#cfc8b8', '#b1aa9b', '#4b5161', '#f4f0e0'];
  rect(ctx, s.left, GROUND, s.wide, 72, path);
  for (let x = Math.floor(s.left / 64) * 64; x < s.left + s.wide; x += 64) p(`M${x} ${GROUND}h2.500L${x - 12} 504h-2.500Z`, line);
  rect(ctx, s.left, 502, s.wide, 9, kerb);
  rect(ctx, s.left, 511, s.wide, HEIGHT - 511, road);
  for (let x = Math.floor(s.left / 90) * 90; x < s.left + s.wide; x += 90) rect(ctx, x, 571, 46, 5, dash, 2);
  if (s.sky === 'rain' || s.sky === 'storm') {
    ctx.globalAlpha = 0.18;
    for (let x = Math.floor(s.left / 330) * 330; x < s.left + s.wide; x += 330) pen(ctx, t).e(x + 70, 540, 76, 7, '#cfe6ff');
    ctx.globalAlpha = 1;
  }
  // trees and lamps in the gaps between buildings
  PLACES.forEach((id, i) => {
    const x = i === 0 ? 62 : (DOORS[PLACES[i - 1]] + DOORS[id]) / 2 + (id === 'swap' ? 22 : 0);
    const sway = Math.sin(t * 1.2 + i) * 2.500;
    if (i % 2 === 0) {
      rect(ctx, x - 5, 372, 10, 66, '#7a5033', 3);
      const [a, b] = s.night ? ['#1f6b45', '#2a8656'] : ['#35b46a', '#57cf86'];
      c(x + sway, 350, 31, a);
      c(x - 16 + sway, 366, 21, a);
      c(x + 17 + sway, 364, 22, b);
    } else {
      l(`M${x} 440V338Q${x} 322 ${x + 18} 322`, s.night ? '#7b86ad' : '#4a5878', 6);
      if (s.night) {
        const glow = ctx.createRadialGradient(x + 24, 328, 2, x + 24, 340, 92);
        glow.addColorStop(0, 'rgba(255,224,140,.55)');
        glow.addColorStop(1, 'rgba(255,224,140,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 76, 240, 200, 200);
      }
      rect(ctx, x + 14, 317, 22, 11, s.night ? '#ffeeb0' : '#dfe6f2', 5);
    }
  });
}

function rain(ctx: Ctx, s: Scene, t: number): void {
  if (s.sky !== 'rain' && s.sky !== 'storm') return;
  const drops = Math.round(s.wide / (s.sky === 'storm' ? 6 : 13));
  ctx.strokeStyle = s.night ? 'rgba(170,200,255,.42)' : 'rgba(70,100,150,.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < drops; i++) {
    const x = s.left + ((i * 71.7) % (s.wide + 60));
    const y = ((i * 131 + t * 760) % (HEIGHT + 60)) - 40;
    ctx.moveTo(x - y * 0.12, y);
    ctx.lineTo(x - y * 0.12 - 3, y + 22);
  }
  ctx.stroke();
  if (s.sky === 'storm' && t % 9 < 0.12) {
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(s.left, 0, s.wide, HEIGHT);
  }
}

export function drawCity(ctx: Ctx, city: City, s: Scene): void {
  const { t } = city;
  ctx.save();
  ctx.translate(-s.left, 0);
  const seen = (x: number, w: number) => x + w > s.left && x < s.left + s.wide;
  backdrop(ctx, s, t);
  plane(ctx, s, t);
  street(ctx, s, t);
  for (const id of PLACES) if (seen(DOORS[id] - 200, 400)) BUILD[id](ctx, s, t, DOORS[id]);
  for (const m of [...city.people].sort((a, b) => a.y - b.y)) if (seen(m.x - 30, 60)) person(ctx, m, t, m === s.picked);
  for (const b of city.buses) if (seen(b.x, BUS_W + 130)) bus(ctx, b, s, t);
  for (const m of city.limos) if (seen(m.x - 40, LIMO_W + 80)) limo(ctx, m, s, t);
  rain(ctx, s, t);
  ctx.restore();
}

export const cityLabel = (): string => `A cartoon street with ${PLACES.map((id) => PLACE_INFO[id].name).join(', ')}. Red buses arrive and people walk from them to the buildings.`;
