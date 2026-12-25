import { encodeGif, type GifFrame } from './gif';

const PAPER = '#fbf9f2';
const SLOT = '#23262d';
const BACK = '#14171c'; // always dark: the torn edge disappears on a light page
const STEPS = 26; // same feed as the page's print-out animation
const SIDE = 20;
const FEED = 29; // where the paper leaves the printer
const FOOT = 24;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Every colour the drawing can contain: plain colours and the blends along the edges between them. */
function paletteFor(stamp: string): number[][] {
  const ramp = (a: string, b: string, n: number) => Array.from({ length: n }, (_, i) => rgb(a).map((v, c) => Math.round(v + ((rgb(b)[c] - v) * i) / (n - 1))));
  return [...ramp(PAPER, '#23211d', 72), ...ramp(PAPER, '#eeece6', 14), ...ramp(PAPER, '#625d52', 40), ...ramp(PAPER, stamp, 48), ...ramp(PAPER, BACK, 32), ...ramp(BACK, SLOT, 24), ...ramp(SLOT, '#07080a', 24)];
}

/** Draws the receipt on the page exactly where the browser laid it out, without its stamp. */
function drawPaper(paper: HTMLElement, scale: number): HTMLCanvasElement {
  const box = paper.getBoundingClientRect();
  const { width: w, height: h } = box;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  for (let x = w / 2 + 7 * (2 * Math.ceil(w / 28) + 1), low = false; x > -14; x -= 7, low = !low) ctx.lineTo(x, low ? h : h - 7);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  const shade = ctx.createLinearGradient(0, 0, w, 0);
  for (const [at, a] of [[0, 0.05], [0.06, 0], [0.94, 0], [1, 0.05]]) shade.addColorStop(at, `rgba(0,0,0,${a})`);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  const range = document.createRange();
  for (const el of paper.querySelectorAll<HTMLElement>('*:not(.paper-stamp)')) {
    const css = getComputedStyle(el);
    const at = el.getBoundingClientRect();
    const x = at.left - box.left;
    if (css.backgroundColor !== 'rgba(0, 0, 0, 0)') {
      ctx.fillStyle = css.backgroundColor;
      ctx.fillRect(x, at.top - box.top, at.width, at.height);
    }
    for (const side of ['Top', 'Bottom'] as const) {
      const size = parseFloat(css[`border${side}Width`]);
      if (!size) continue;
      const style = css[`border${side}Style`];
      const y = side === 'Top' ? at.top - box.top + size / 2 : at.bottom - box.top - size / 2;
      ctx.strokeStyle = css[`border${side}Color`];
      ctx.lineWidth = size;
      ctx.setLineDash(style === 'dashed' ? [3, 3] : style === 'dotted' ? [1, 2] : []);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + at.width, y);
      ctx.stroke();
    }
    ctx.fillStyle = css.color;
    ctx.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    const ascent = ctx.measureText('0').fontBoundingBoxAscent;
    for (const node of el.childNodes) {
      if (!(node instanceof Text)) continue;
      let i = 0;
      for (const char of node.data) {
        range.setStart(node, i);
        range.setEnd(node, (i += char.length));
        const r = range.getBoundingClientRect();
        if (char.trim() && r.width) ctx.fillText(char, r.left - box.left, r.top - box.top + ascent);
      }
    }
  }
  return canvas;
}

/** The receipt coming out of the printer and being stamped, as a looping GIF. */
export async function receiptGif(paper: HTMLElement): Promise<Blob> {
  await document.fonts.ready;
  const full = { w: paper.offsetWidth + SIDE * 2, h: paper.offsetHeight + FEED + FOOT };
  // X refuses GIFs taller than 1080 pixels
  const scale = Math.min(2, 1080 / full.h);
  const W = Math.floor(full.w * scale);
  const H = Math.floor(full.h * scale);
  const sheet = drawPaper(paper, scale);
  const stamp = paper.querySelector<HTMLElement>('.paper-stamp')!;
  const css = getComputedStyle(stamp);
  const colours = paletteFor(stamp.classList.contains('failed') ? '#b3261e' : '#1c7a4d');

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const nearest = new Map<number, number>();
  const frames: GifFrame[] = [];

  const draw = (fed: number, stampAt: number | null) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = BACK;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, FEED * scale, W, H);
    ctx.clip();
    ctx.drawImage(sheet, Math.round(SIDE * scale), Math.round(FEED * scale - sheet.height * (1 - fed)));
    ctx.restore();
    ctx.scale(scale, scale);
    const bar = (x: number, y: number, w: number, h: number, colour: string) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(x + h / 2, y + h / 2, h / 2, Math.PI / 2, -Math.PI / 2);
      ctx.arc(x + w - h / 2, y + h / 2, h / 2, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
    };
    bar(6, 16, full.w - 12, 26, SLOT);
    bar(18, 24, full.w - 36, 10, '#07080a');
    if (stampAt === null) return;
    const w = stamp.offsetWidth;
    const h = stamp.offsetHeight;
    ctx.translate(SIDE + stamp.offsetLeft + w / 2, FEED + stamp.offsetTop + h / 2);
    ctx.rotate((-7 * Math.PI) / 180);
    ctx.scale(2.4 - 1.4 * stampAt, 2.4 - 1.4 * stampAt);
    ctx.globalAlpha = 0.85 * stampAt;
    ctx.strokeStyle = ctx.fillStyle = css.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(1.5 - w / 2, 1.5 - h / 2, w - 3, h - 3, 5);
    ctx.stroke();
    ctx.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const word = stamp.textContent!;
    const step = (w - 34) / word.length; // inside the 14px padding and 3px border
    [...word].forEach((c, i) => ctx.fillText(c, 17 - w / 2 + step * (i + 0.45), 1));
    ctx.globalAlpha = 1;
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  };
  const keep = (delay: number, top = 0, bottom = H) => {
    const y = Math.max(0, Math.floor(top));
    const height = Math.min(H, Math.ceil(bottom)) - y;
    const { data } = ctx.getImageData(0, y, W, height);
    const pixels = new Uint8Array(W * height);
    for (let i = 0; i < pixels.length; i++) {
      const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
      const key = (r << 16) | (g << 8) | b;
      let best = nearest.get(key);
      if (best === undefined) {
        const far = (c: number[]) => (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2;
        best = colours.reduce((a, c, n) => (far(c) < far(colours[a]) ? n : a), 0);
        nearest.set(key, best);
      }
      pixels[i] = best;
    }
    frames.push({ x: 0, y, width: W, height, delay, pixels });
  };

  // each frame only stores the part that changed
  draw(0, null);
  keep(40);
  for (let i = 1; i <= STEPS; i++) {
    draw(i / STEPS, null);
    keep(10, FEED * scale, FEED * scale + (sheet.height * i) / STEPS + 1);
  }
  const middle = (FEED + stamp.offsetTop + stamp.offsetHeight / 2) * scale;
  for (const at of [0.35, 0.75, 1]) {
    draw(1, at);
    keep(at < 1 ? 6 : 350, middle - 90 * scale, middle + 90 * scale);
  }
  return new Blob([encodeGif(W, H, colours, frames)], { type: 'image/gif' });
}
