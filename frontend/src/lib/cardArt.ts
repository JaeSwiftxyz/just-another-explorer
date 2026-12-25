/** The animals on the trading cards, drawn from plain shapes. Each fits a 470 x 300 window with its middle at 0,0. */

export type Animal = 'whale' | 'cat' | 'robot' | 'bull' | 'fox' | 'magpie' | 'owl' | 'bee' | 'bear' | 'chick' | 'pigeon';
type Ctx = CanvasRenderingContext2D;

export const INK = '#12141a';
export const pen = (ctx: Ctx, t: number) => ({
  c: (x: number, y: number, r: number, fill: string) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = fill;
    ctx.fill();
  },
  e: (x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, 7);
    ctx.fillStyle = fill;
    ctx.fill();
  },
  p: (d: string, fill: string) => {
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(d));
  },
  l: (d: string, colour: string, width: number) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(d));
  },
  /** Both sides at once: the shape and its mirror image. */
  two: (draw: () => void) => {
    draw();
    ctx.save();
    ctx.scale(-1, 1);
    draw();
    ctx.restore();
  },
  t,
});
type Pen = ReturnType<typeof pen>;

interface Look {
  back: string;
  shade: string;
  eyes: [number, number][];
  size: number;
  draw: (p: Pen) => void;
  /** pupil shape: round unless it says otherwise */
  pupil?: 'slit' | 'light';
  shut?: boolean;
  /** a dark background, so words on it are white */
  dark?: boolean;
}

export const ANIMALS: Record<Animal, Look> = {
  whale: {
    back: '#3f7cf4', shade: '#2f63d6', eyes: [[-112, 22]], size: 13, dark: true,
    draw: ({ e, p, l, t }) => {
      const s = Math.sin(t * 2) * 5;
      l(`M-52-92Q-56-${128 + s} -88-${126 + s}M-52-92Q-48-${132 + s} -16-${130 + s}`, '#dff1ff', 13);
      p('M-196 52Q-190-84-46-88Q84-92 134 8Q150-14 138-66Q172-62 180-34Q196-62 226-58Q222 6 180 34Q150 104 40 108L-130 108Q-196 100-196 52Z', '#17233f');
      p('M-195 62Q-120 74-60 62Q20 48 60 106L40 108L-130 108Q-192 102-195 62Z', '#eaf2ff');
      l('M-160 82Q-120 88-84 84M-140 97Q-90 102-40 95', '#9fb8e6', 5);
      p('M-30 62Q4 70 14 118Q-34 118-46 74Z', '#0e1830');
      e(-138, 40, 13, 8, '#ff8fa3');
      p(`M-240 ${104 + s / 2}Q-210 86-180 ${104 + s / 2}T-120 ${104 + s / 2}T-60 ${104 + s / 2}T0 ${104 + s / 2}T60 ${104 + s / 2}T120 ${104 + s / 2}T180 ${104 + s / 2}T240 ${104 + s / 2}V160H-240Z`, '#8ec5ff');
      p(`M-240 ${126 - s / 2}Q-205 110-170 ${126 - s / 2}T-100 ${126 - s / 2}T-30 ${126 - s / 2}T40 ${126 - s / 2}T110 ${126 - s / 2}T180 ${126 - s / 2}T250 ${126 - s / 2}V160H-240Z`, '#dff1ff');
    },
  },
  cat: {
    back: '#ff5a5f', shade: '#e8444b', eyes: [[-44, -14], [44, -14]], size: 25, pupil: 'slit',
    draw: ({ e, p, l, two }) => {
      p('M-96 160Q-100 60 0 56Q100 60 96 160Z', '#23252e');
      p('M-104-128Q-96-136-86-128L-42-88Q0-98 42-88L86-128Q96-136 104-128Q122-60 114-6Q100 84 0 86Q-100 84-114-6Q-122-60-104-128Z', '#2c2f3a');
      two(() => p('M-96-108L-58-76L-100-52Z', '#ff9fb0'));
      l('M0-88V-58M-18-85V-66M18-85V-66', '#15171d', 8);
      e(0, 44, 42, 27, '#f4f0e8');
      p('M-11 26H11Q11 36 0 42Q-11 36-11 26Z', '#ff8fa3');
      l('M0 42V50Q-8 60-20 54M0 50Q8 60 20 54', INK, 5);
      two(() => l('M-60 38L-128 28M-60 50L-126 58', '#f4f0e8', 4));
      // a plaster, for the lives already used
      p('M58-74L88-44Q94-38 88-32L82-26Q76-20 70-26L40-56Q34-62 40-68L46-74Q52-80 58-74Z', '#f6c89a');
      l('M58-57L64-51M70-45L70-45M64-57L58-51', '#c98f58', 4);
    },
  },
  robot: {
    back: '#22c3b5', shade: '#12a698', eyes: [[-44, -20], [44, -20]], size: 21, pupil: 'light',
    draw: ({ c, p, l, two, t }) => {
      p('M-86 160V112Q-86 92-66 92H66Q86 92 86 112V160Z', '#55607a');
      l('M0-92V-122', '#2b3142', 9);
      c(0, -128, 13, Math.floor(t * 1.5) % 2 ? '#ffd23f' : '#ff5a5f');
      two(() => p('M-134-34H-108V26H-134Q-142 26-142 18V-26Q-142-34-134-34Z', '#2b3142'));
      p('M-84-94H84Q114-94 114-64V52Q114 82 84 82H-84Q-114 82-114 52V-64Q-114-94-84-94Z', '#e9eef6');
      p('M-114 34H114V52Q114 82 84 82H-84Q-114 82-114 52Z', '#c6cfdf');
      p('M-72-62H72Q92-62 92-42V0Q92 20 72 20H-72Q-92 20-92 0V-42Q-92-62-72-62Z', '#12141a');
      p('M-46 42H46Q54 42 54 50V58Q54 66 46 66H-46Q-54 66-54 58V50Q-54 42-46 42Z', '#2b3142');
      l('M-28 46V62M-9 46V62M9 46V62M28 46V62', '#8b97b0', 5);
      two(() => c(-96, 58, 6, '#8b97b0'));
      l('M-40 124H-8M-40 140H-20', '#8ff0e6', 7);
      c(38, 130, 14, '#ffd23f');
    },
  },
  bull: {
    back: '#ff8a1f', shade: '#ea7307', eyes: [[-46, -30], [46, -30]], size: 15,
    draw: ({ c, e, p, l, two }) => {
      p('M-150 160Q-130 50 0 50Q130 50 150 160Z', '#5a2416');
      two(() => {
        p('M-66-66Q-128-66-132-138Q-204-52-84-22Z', '#fff3dc');
        p('M-132-138Q-150-116-152-94Q-138-88-122-96Q-131-114-132-138Z', '#12141a');
        e(-112, -18, 36, 17, '#7a3420', 0.35);
        e(-108, -16, 21, 9, '#ff9fb0', 0.35);
      });
      p('M-84-82Q0-112 84-82Q96-30 68 30L58 80Q0 120-58 80L-68 30Q-96-30-84-82Z', '#7a3420');
      p('M-34-98Q0-120 34-98Q30-60 12-50Q8-64 0-46Q-8-64-14-50Q-30-62-34-98Z', '#3d160c');
      e(0, 72, 66, 42, '#ffb9a8');
      two(() => e(-26, 64, 10, 14, '#7a3420', 0.3));
      l('M-20 82Q-20 116 0 116Q20 116 20 82', '#ffd23f', 9);
      two(() => l('M-68-58L-32-48', '#3d160c', 11));
      c(0, 0, 0, INK);
    },
  },
  fox: {
    back: '#7ed957', shade: '#62c23a', eyes: [[-46, -10], [46, -10]], size: 16,
    draw: ({ e, p, two }) => {
      p('M-110 160Q-96 70 0 66Q96 70 110 160Z', '#d9490f');
      p('M-48 160Q-40 92 0 78Q40 92 48 160Z', '#fff6ea');
      two(() => {
        p('M-112-138Q-104-146-94-136L-28-74L-104-26Q-126-84-112-138Z', '#f4641e');
        p('M-100-112L-54-70L-96-48Q-106-80-100-112Z', '#2a1410');
      });
      p('M-116-34Q-92-88 0-88Q92-88 116-34Q92 40 22 92Q0 108-22 92Q-92 40-116-34Z', '#f4641e');
      two(() => p('M-116-34Q-78-10-40 22Q-14 46-4 100Q-14 100-22 92Q-92 40-116-34Z', '#fff6ea'));
      p('M-14-88Q0-50 14-88Z', '#ffd9b8');
      e(0, 88, 17, 13, INK);
      e(-5, 84, 5, 3, '#ffffff');
    },
  },
  magpie: {
    back: '#ffd23f', shade: '#f2bd16', eyes: [[-34, -52], [34, -52]], size: 15,
    draw: ({ c, e, p, l, two }) => {
      two(() => p('M-60 20Q-150 60-142 160H-50Z', '#1f4fd1'));
      p('M-104 160Q-118 20 0 10Q118 20 104 160Z', '#12141a');
      e(0, 122, 66, 68, '#ffffff');
      c(0, -46, 82, '#171a22');
      two(() => e(-34, -52, 26, 27, '#2b3142'));
      p('M-24-32Q0-48 24-32Q14-2 0 26Q-14-2-24-32Z', '#8b97b0');
      l('M-20-22Q0-14 20-22', '#4c566c', 4);
      c(0, 46, 33, '#d98e04');
      c(0, 43, 33, '#ffc933');
      c(0, 43, 24, '#ffe27a');
      p('M-10 32H12L8 38H-14ZM-14 40H8L12 46H-10ZM-10 48H12L8 54H-14Z', '#b87400');
      two(() => l('M-88 74Q-80 104-88 140', '#3f7cf4', 7));
    },
  },
  owl: {
    back: '#8b6cf0', shade: '#7453de', eyes: [[-45, -22], [45, -22]], size: 25, dark: true,
    draw: ({ c, p, l, two }) => {
      p('M-122 160Q-134 20 0 16Q134 20 122 160Z', '#5b3a24');
      p('M-74 160Q-80 62 0 58Q80 62 74 160Z', '#e8c99a');
      l('M-44 104Q-33 118-22 104Q-11 118 0 104Q11 118 22 104Q33 118 44 104M-44 132Q-33 146-22 132Q-11 146 0 132Q11 146 22 132Q33 146 44 132', '#a9764a', 6);
      p('M-122-132Q-84-112-62-88Q0-108 62-88Q84-112 122-132Q132-66 112-4Q86 66 0 68Q-86 66-112-4Q-132-66-122-132Z', '#7a5033');
      two(() => {
        c(-45, -22, 53, '#e8c99a');
        c(-45, -22, 43, '#fff6ea');
        l('M-108-96L-22-58', '#5b3a24', 13);
      });
      p('M0-8Q17 6 13 26Q8 42 0 48Q-8 42-13 26Q-17 6 0-8Z', '#ff9f1c');
    },
  },
  bee: {
    back: '#4cc3ff', shade: '#2caeee', eyes: [[-42, -18], [42, -18]], size: 27,
    draw: ({ c, e, p, l, two, t }) => {
      const flap = Math.sin(t * 22) * 0.09;
      two(() => {
        e(-134, 14, 82, 38, 'rgba(255,255,255,.88)', 0.5 + flap);
        e(-118, 72, 56, 25, 'rgba(255,255,255,.66)', -0.2 - flap);
        l('M-30-92Q-40-130-70-128', '#12141a', 8);
        c(-73, -128, 12, '#12141a');
      });
      p('M-84 160Q-98 52 0 50Q98 52 84 160Z', '#ffc21f');
      p('M-88 104H88L87 132H-87Z', '#12141a');
      c(0, -14, 92, '#ffd23f');
      p('M-74-68Q0-134 74-68Q0-90-74-68Z', '#12141a');
      two(() => e(-66, 26, 15, 10, '#ff9f6b'));
      l('M-20 34Q0 54 20 34', '#12141a', 7);
    },
  },
  bear: {
    back: '#3d4a7a', shade: '#33406c', eyes: [[-42, 0], [42, 0]], size: 17, shut: true, dark: true,
    draw: ({ c, e, p, l, two, t }) => {
      p('M-150 160Q-140 70 0 66Q140 70 150 160Z', '#6d432b');
      two(() => {
        c(-80, -62, 34, '#8a5839');
        c(-80, -62, 18, '#e0a77d');
      });
      p('M-112 6Q-112-88 0-88Q112-88 112 6Q108 96 0 98Q-108 96-112 6Z', '#8a5839');
      e(0, 48, 50, 38, '#eac39f');
      p('M-19 28Q0 18 19 28Q16 46 0 50Q-16 46-19 28Z', INK);
      l('M0 50V60Q-8 70-20 64M0 60Q8 70 20 64', INK, 5);
      p('M-88-62Q-30-108 88-58L112-128Q124-150 100-150Q-20-152-88-62Z', '#ff5a5f');
      l('M-90-60Q-10-98 90-56', '#fff6ea', 20);
      c(116, -136, 17, '#fff6ea');
      for (const [x, y, s] of [[134, -46, 15], [162, -84, 21], [196, -124, 28]]) {
        const lift = Math.sin(t * 1.6 + x) * 4;
        l(`M${x} ${y + lift}h${s}l${-s} ${s}h${s}`, '#dfe6ff', s / 4);
      }
    },
  },
  chick: {
    back: '#ff8fb8', shade: '#f576a4', eyes: [[-36, -36], [36, -36]], size: 14,
    draw: ({ c, e, p, l, two }) => {
      l('M0-116Q-6-138-24-140M0-116Q2-142 18-146', '#f2b705', 8);
      c(0, -20, 98, '#ffd93b');
      p('M-20-22Q0-36 20-22Q14 2 0 6Q-14 2-20-22Z', '#ff8a1f');
      l('M-17-14Q0-6 17-14', '#d96a06', 4);
      two(() => e(-62, -8, 15, 9, '#ffab4a'));
      p('M-122 26L-86 2L-58 34L-28 6L0 36L30 6L60 34L88 2L122 26Q130 160 0 164Q-130 160-122 26Z', '#ffffff');
      p('M122 26Q130 160 0 164Q90 140 94 6Z', '#e6e9f2');
      two(() => c(-60, 84, 9, '#ffd0e0'));
      c(-4, 112, 12, '#ffd0e0');
      c(34, 74, 6, '#ffd0e0');
    },
  },
  pigeon: {
    back: '#b7bfcc', shade: '#a3adbd', eyes: [[-37, -56], [37, -56]], size: 17,
    draw: ({ c, e, p, l, two }) => {
      p('M-128 160Q-124 40 0 34Q124 40 128 160Z', '#7d8aa3');
      two(() => {
        p('M-122 160Q-128 90-92 64Q-64 110-72 160Z', '#596580');
        l('M-108 118L-76 108M-110 140L-74 130', '#2b3142', 9);
      });
      p('M-58-10H58Q80 40 62 82Q0 112-62 82Q-80 40-58-10Z', '#1fa37a');
      p('M-67 34Q0 58 67 34Q74 60 62 82Q0 112-62 82Q-74 60-67 34Z', '#8456d6');
      c(0, -52, 78, '#5f6c88');
      two(() => c(-37, -56, 25, '#ff9f1c'));
      p('M-13-28Q0-38 13-28Q11 10 0 20Q-11 10-13-28Z', '#2b3142');
      two(() => e(-9, -28, 12, 9, '#ffffff', 0.3));
    },
  },
};

export type Extra = '' | 'shades' | 'glasses' | 'monocle' | 'patch' | 'laser';
export const EXTRAS: Extra[] = ['', 'glasses', '', 'shades', '', 'monocle', 'patch', 'laser'];
export const PATTERNS = ['rays', 'dots', 'stripes', 'rings'] as const;
export type Pattern = (typeof PATTERNS)[number];

function backdrop(ctx: Ctx, pattern: Pattern, colour: string, t: number): void {
  ctx.fillStyle = ctx.strokeStyle = colour;
  if (pattern === 'rays') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + t * 0.05;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 420, a, a + Math.PI / 12);
      ctx.fill();
    }
  } else if (pattern === 'dots') {
    for (let y = -4; y <= 4; y++) for (let x = -6; x <= 6; x++) {
      ctx.beginPath();
      ctx.arc(x * 44 + (y % 2 ? 22 : 0), y * 38, 9, 0, 7);
      ctx.fill();
    }
  } else if (pattern === 'stripes') {
    ctx.lineWidth = 24;
    for (let i = -9; i <= 9; i++) ctx.stroke(new Path2D(`M${i * 54 - 160} 200L${i * 54 + 160}-200`));
  } else {
    ctx.lineWidth = 20;
    for (let r = 60; r < 340; r += 48) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 7);
      ctx.stroke();
    }
  }
}

function eyes(ctx: Ctx, look: Look, t: number): void {
  const { c, e, l } = pen(ctx, t);
  const blink = look.shut ? 1 : Math.max(0, 1 - Math.abs(((t + 1.4) % 4.2) - 0.12) / 0.1);
  for (const [x, y] of look.eyes) {
    const r = look.size;
    if (blink > 0.5) {
      l(`M${x - r} ${y}Q${x} ${y + r * 0.8} ${x + r} ${y}`, look.pupil ? '#ffffff' : INK, 6);
    } else if (look.pupil === 'light') {
      c(x, y, r, '#7dfff0');
      c(x, y, r * 0.45, '#ffffff');
    } else if (look.pupil === 'slit') {
      e(x, y, r, r * 0.86, '#d8f04a');
      e(x, y, r * 0.3, r * 0.76, INK);
      c(x + r * 0.3, y - r * 0.34, r * 0.17, '#ffffff');
    } else {
      if (r < 20) c(x, y, r + 5, '#ffffff');
      c(x, y, r, INK);
      c(x + r * 0.34, y - r * 0.36, r * 0.32, '#ffffff');
    }
  }
}

function extra(ctx: Ctx, look: Look, what: Extra, t: number): void {
  const { l, p } = pen(ctx, t);
  const r = Math.max(26, look.size + 11);
  const one = look.eyes[look.eyes.length - 1];
  const ring = ([x, y]: [number, number], colour: string, width: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.stroke();
  };
  const [a] = look.eyes;
  if (what === 'laser' && !look.shut) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const [x, y] of look.eyes) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.25, '#ff2a2a');
      glow.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
      const flare = r * (2.6 + Math.sin(t * 5) * 0.3);
      p(`M${x - flare} ${y}L${x} ${y - 5}L${x + flare} ${y}L${x} ${y + 5}Z`, '#ff6b6b');
    }
    ctx.restore();
  } else if (what === 'monocle' || (what === 'glasses' && look.eyes.length === 1)) {
    ring(one, '#ffd23f', 7);
    l(`M${one[0] + r * 0.7} ${one[1] + r * 0.7}Q${one[0] + r * 1.5} ${one[1] + r * 2} ${one[0] + r * 0.9} ${one[1] + r * 3.2}`, '#ffd23f', 4);
  } else if (what === 'glasses') {
    look.eyes.forEach((at) => ring(at, '#12141a', 7));
    l(`M${a[0] + r} ${a[1]}Q0 ${a[1] - 9} ${one[0] - r} ${one[1]}`, INK, 7);
  } else if (what === 'shades' && !look.shut) {
    for (const [x, y] of look.eyes) {
      p(`M${x - r - 5} ${y - r * 0.7}H${x + r + 5}Q${x + r + 6} ${y + r} ${x} ${y + r}Q${x - r - 6} ${y + r} ${x - r - 5} ${y - r * 0.7}Z`, INK);
      l(`M${x - r * 0.4} ${y - r * 0.25}L${x - r * 0.75} ${y + r * 0.35}`, 'rgba(255,255,255,.7)', 5);
    }
    if (look.eyes.length > 1) l(`M${a[0]} ${a[1] - r * 0.55}H${one[0]}`, INK, 9);
  } else if (what === 'patch' && look.eyes.length > 1) {
    const [x, y] = one;
    l(`M${x - r * 1.2} ${y + r * 0.2}L${x + r * 1.7} ${y - r * 1.5}M${x - r} ${y}L${x - r * 3.6} ${y - r * 1.7}`, INK, 6);
    p(`M${x - r} ${y - r * 0.7}H${x + r}Q${x + r} ${y + r} ${x} ${y + r * 1.05}Q${x - r} ${y + r} ${x - r} ${y - r * 0.7}Z`, INK);
  }
}

export function drawAnimal(ctx: Ctx, animal: Animal, pattern: Pattern, what: Extra, t: number): void {
  const look = ANIMALS[animal];
  ctx.fillStyle = look.back;
  ctx.fillRect(-240, -160, 480, 320);
  backdrop(ctx, pattern, look.shade, t);
  ctx.save();
  ctx.translate(0, Math.sin(t * 1.7) * 3 + 4);
  look.draw(pen(ctx, t));
  eyes(ctx, look, t);
  extra(ctx, look, what, t);
  ctx.restore();
}
