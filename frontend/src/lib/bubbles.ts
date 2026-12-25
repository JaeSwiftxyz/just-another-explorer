export interface Bubble {
  x: number;
  y: number;
  r: number;
}

/** Circles sized by value, packed around the middle without touching. The same input always gives the same picture. */
export function packBubbles(values: number[], width: number, height: number, gap = 7): Bubble[] {
  const total = values.reduce((sum, v) => sum + v, 0) || 1;
  const biggest = Math.min(width, height) * 0.27;
  const smallest = Math.min(width, height) * 0.045;
  const size = (v: number, scale: number) => Math.max(smallest, Math.min(biggest, Math.sqrt((v / total) * scale)));
  // aim for circles covering 38% of the space, or small enough that they can all fit
  const scale = (width * height * 0.38) / Math.PI;
  const bubbles = values.map((v, i) => {
    const angle = i * 2.399963;
    const reach = Math.sqrt(i / values.length) * Math.min(width, height) * 0.45;
    return { x: width / 2 + Math.cos(angle) * reach * (width / height > 1 ? 1.5 : 1), y: height / 2 + Math.sin(angle) * reach, r: size(v, scale) };
  });
  for (let round = 0; round < 500; round++) {
    // drift to the middle early on, then only push apart
    const pull = round < 300 ? 0.012 : 0;
    for (const b of bubbles) {
      b.x += (width / 2 - b.x) * pull;
      b.y += (height / 2 - b.y) * pull * 1.6;
    }
    for (let i = 0; i < bubbles.length; i++) {
      for (let j = i + 1; j < bubbles.length; j++) {
        const a = bubbles[i];
        const b = bubbles[j];
        const dx = b.x - a.x || 0.01;
        const dy = b.y - a.y;
        const far = Math.hypot(dx, dy);
        const over = a.r + b.r + gap - far;
        if (over <= 0) continue;
        // the smaller one gives way
        const share = b.r / (a.r + b.r);
        a.x -= (dx / far) * over * share;
        a.y -= (dy / far) * over * share;
        b.x += (dx / far) * over * (1 - share);
        b.y += (dy / far) * over * (1 - share);
      }
    }
    for (const b of bubbles) {
      b.x = Math.max(b.r + 4, Math.min(width - b.r - 4, b.x));
      b.y = Math.max(b.r + 4, Math.min(height - b.r - 4, b.y));
    }
  }
  return bubbles;
}

/** Puts wallets joined by links, directly or through each other, into numbered groups. */
export function linkGroups(links: { a: string; b: string }[]): Map<string, number> {
  const group = new Map<string, number>();
  let next = 0;
  for (const { a, b } of links) {
    const from = group.get(b);
    const to = group.get(a) ?? from ?? next++;
    group.set(a, to);
    group.set(b, to);
    if (from !== undefined && from !== to) for (const [key, g] of group) if (g === from) group.set(key, to);
  }
  return group;
}
